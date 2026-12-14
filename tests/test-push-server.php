<?php
/**
 * Push server: jobs, batches, results, locks.
 *
 * @package BWPN
 */

/**
 * Covers upstream root causes 1, 2, 6 and 7.
 */
class Test_Push_Server extends BWPN_Test_Case {

	/**
	 * Schedules a broadcast.
	 *
	 * @return int
	 */
	private function job() {
		$id = BWPN_Lib_Push_Server::schedule_broadcast( BWPN_Lib_Payload::build( 'Hello', 'Title' ) );
		$this->assertIsInt( $id );
		return $id;
	}

	public function test_sends_to_everyone_in_id_batches() {
		$this->make_subscribers( 7 );
		BWPN_Settings::update( array( 'batch_size' => 3 ) );
		$id = $this->job();

		$this->assertSame( BWPN_Lib_Db::STATUS_COMPLETED, BWPN_Lib_Push_Server::execute_job( $id, 100 ) );
		$this->assertSame( array( 3, 3, 1 ), array_map( 'count', $this->sent ) );
		$job = BWPN_Lib_Db::get_notification( $id );
		$this->assertSame( 7, (int) $job->succeeded );
		$this->assertSame( 7, (int) $job->total );
		$this->assertNotNull( $job->finished_at );
	}

	public function test_expired_subscribers_are_deleted_and_nobody_is_skipped() {
		// Root cause 6: deleting rows mid-send must not shift the next batch.
		$this->make_subscribers( 6, 'ok' );
		$this->make_subscribers( 6, 'gone' );
		$this->responses = array( 'gone' => BWPN_Lib_Push_Server::RESULT_EXPIRED );
		BWPN_Settings::update( array( 'batch_size' => 4 ) );
		$id = $this->job();

		BWPN_Lib_Push_Server::execute_job( $id, 100 );
		$sent = array_merge( ...$this->sent );
		$this->assertCount( 12, $sent );
		$this->assertCount( 12, array_unique( $sent ) );
		$this->assertSame( 6, BWPN_Lib_Db::count_subscribers() );
		$this->assertSame( 6, (int) BWPN_Lib_Db::get_notification( $id )->expired );
	}

	public function test_zero_success_batch_does_not_stop_the_job() {
		// Root cause 1.
		$this->make_subscribers( 3, 'gone' );
		$this->make_subscribers( 3, 'ok' );
		$this->responses = array( 'gone' => BWPN_Lib_Push_Server::RESULT_EXPIRED );
		BWPN_Settings::update( array( 'batch_size' => 3 ) );
		$id = $this->job();

		$this->assertSame( BWPN_Lib_Db::STATUS_COMPLETED, BWPN_Lib_Push_Server::execute_job( $id, 100 ) );
		$this->assertSame( 3, (int) BWPN_Lib_Db::get_notification( $id )->succeeded );
	}

	public function test_auth_errors_never_delete_subscribers() {
		// Root cause 7.
		$this->make_subscribers( 4 );
		$this->responses = array( 'sub' => BWPN_Lib_Push_Server::RESULT_AUTH );
		$id              = $this->job();

		$this->assertSame( BWPN_Lib_Db::STATUS_FAILED, BWPN_Lib_Push_Server::execute_job( $id, 100 ) );
		$this->assertSame( 4, BWPN_Lib_Db::count_subscribers() );
		$this->assertStringContainsString( 'VAPID', BWPN_Lib_Db::get_notification( $id )->last_error );
		foreach ( BWPN_Lib_Db::get_subscribers( 0, 10 ) as $s ) {
			$this->assertSame( 0, (int) $s->failure_count );
		}
	}

	public function test_failures_count_and_daily_cleanup_removes_repeat_failures() {
		$this->make_subscribers( 2, 'flaky' );
		$this->responses = array( 'flaky' => BWPN_Lib_Push_Server::RESULT_RETRY );
		BWPN_Settings::update( array( 'max_failures' => 2 ) );
		BWPN_Lib_Push_Server::execute_job( $this->job(), 100 );
		BWPN_Cron::run_daily();
		$this->assertSame( 2, BWPN_Lib_Db::count_subscribers() );
		BWPN_Lib_Push_Server::execute_job( $this->job(), 100 );
		BWPN_Cron::run_daily();
		$this->assertSame( 0, BWPN_Lib_Db::count_subscribers() );
	}

	public function test_stale_lock_is_taken_over_and_fresh_lock_is_respected() {
		// Root cause 2.
		$this->make_subscribers( 2 );
		$id = $this->job();
		BWPN_Lib_Db::update_notification(
			$id,
			array(
				'status'   => BWPN_Lib_Db::STATUS_RUNNING,
				'is_taken' => 1,
				'taken_at' => BWPN_Lib_Db::now(),
			)
		);
		$this->assertSame( '', BWPN_Lib_Push_Server::execute_job( $id, 100 ) );

		BWPN_Lib_Db::update_notification( $id, array( 'taken_at' => BWPN_Lib_Db::now( time() - HOUR_IN_SECONDS ) ) );
		$this->assertContains( $id, BWPN_Lib_Push_Server::watchdog() );
		$this->assertSame( BWPN_Lib_Db::STATUS_COMPLETED, BWPN_Lib_Push_Server::execute_job( $id, 100 ) );
	}

	public function test_scheduled_job_waits_until_due() {
		$this->make_subscribers( 1 );
		$id = BWPN_Lib_Push_Server::schedule_broadcast( BWPN_Lib_Payload::build( 'Later' ), time() + HOUR_IN_SECONDS );
		$this->assertSame( '', BWPN_Lib_Push_Server::execute_job( $id, 100 ) );
		$this->assertSame( array(), $this->sent );
		$this->assertNotFalse( wp_next_scheduled( BWPN_Cron::JOB_HOOK, array( $id ) ) );
	}

	public function test_exceptions_retry_then_fail() {
		$this->make_subscribers( 1 );
		BWPN_Lib_Push_Server::set_sender(
			static function () {
				throw new RuntimeException( 'boom' );
			}
		);
		$id = $this->job();
		$this->assertSame( BWPN_Lib_Db::STATUS_RUNNING, BWPN_Lib_Push_Server::execute_job( $id, 100 ) );
		$this->assertSame( BWPN_Lib_Db::STATUS_RUNNING, BWPN_Lib_Push_Server::execute_job( $id, 100 ) );
		$this->assertSame( BWPN_Lib_Db::STATUS_FAILED, BWPN_Lib_Push_Server::execute_job( $id, 100 ) );
		$this->assertStringContainsString( 'boom', BWPN_Lib_Db::get_notification( $id )->last_error );
	}

	public function test_cancel_and_resume_continue_from_cursor() {
		$ids = $this->make_subscribers( 4 );
		$id  = $this->job();
		BWPN_Lib_Db::update_notification( $id, array( 'last_cursor' => $ids[1] ) );
		$this->assertTrue( BWPN_Lib_Push_Server::cancel_job( $id ) );
		$this->assertTrue( BWPN_Lib_Push_Server::resume_job( $id ) );
		BWPN_Lib_Push_Server::execute_job( $id, 100 );
		$this->assertSame( array( $ids[2], $ids[3] ), $this->sent[0] );
	}

	public function test_classify_maps_push_service_responses() {
		$this->assertSame( 'ok', BWPN_Lib_Push_Server::classify( true, 201 ) );
		$this->assertSame( 'expired', BWPN_Lib_Push_Server::classify( false, 410 ) );
		$this->assertSame( 'expired', BWPN_Lib_Push_Server::classify( false, 404 ) );
		$this->assertSame( 'auth', BWPN_Lib_Push_Server::classify( false, 403 ) );
		$this->assertSame( 'auth', BWPN_Lib_Push_Server::classify( false, 401 ) );
		$this->assertSame( 'invalid', BWPN_Lib_Push_Server::classify( false, 413 ) );
		$this->assertSame( 'retry', BWPN_Lib_Push_Server::classify( false, 503 ) );
		$this->assertSame( 'retry', BWPN_Lib_Push_Server::classify( false, 0 ) );
	}

	public function test_times_are_utc() {
		// Root cause 3.
		update_option( 'timezone_string', 'Australia/Sydney' );
		$this->make_subscribers( 1 );
		$when = time() + 3600;
		$id   = BWPN_Lib_Push_Server::schedule_broadcast( BWPN_Lib_Payload::build( 'x' ), $when );
		$this->assertSame( gmdate( 'Y-m-d H:i:s', $when ), BWPN_Lib_Db::get_notification( $id )->scheduled_at );
	}

	public function test_no_keys_refuses_to_schedule() {
		delete_option( BWPN_Settings::OPTION_PUBLIC_KEY );
		$result = BWPN_Lib_Push_Server::schedule_broadcast( BWPN_Lib_Payload::build( 'x' ) );
		$this->assertWPError( $result );
		BWPN_Activator::ensure_keys();
	}
}
