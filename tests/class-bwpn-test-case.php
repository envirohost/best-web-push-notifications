<?php
/**
 * Shared helpers for the test suite.
 *
 * @package BWPN
 */

/**
 * Base test case: clean tables, real P-256 subscription keys, fake sender.
 */
abstract class BWPN_Test_Case extends WP_UnitTestCase {

	/**
	 * Results the fake sender returns, by endpoint substring => result.
	 *
	 * @var array<string, string>
	 */
	protected $responses = array();

	/**
	 * Batches the fake sender received.
	 *
	 * @var array<int, array<int, int>>
	 */
	protected $sent = array();

	/**
	 * Resets state before each test.
	 */
	public function set_up() {
		parent::set_up();
		global $wpdb;
		foreach ( array( BWPN_Lib_Db::subscribers_table(), BWPN_Lib_Db::notifications_table(), BWPN_Lib_Db::logs_table() ) as $table ) {
			$wpdb->query( "DELETE FROM $table" ); // phpcs:ignore WordPress.DB
		}
		delete_option( BWPN_Settings::OPTION );
		add_option( BWPN_Settings::OPTION, BWPN_Settings::defaults() );
		BWPN_Settings::update( array( 'send_welcome_message' => 0 ) );
		if ( ! BWPN_Settings::has_keys() ) {
			BWPN_Activator::ensure_keys();
		}
		$this->responses = array();
		$this->sent      = array();
		BWPN_Lib_Push_Server::set_sender( array( $this, 'fake_sender' ) );
	}

	/**
	 * Restores the default sender.
	 */
	public function tear_down() {
		BWPN_Lib_Push_Server::set_sender( null );
		parent::tear_down();
	}

	/**
	 * Fake push service.
	 *
	 * @param object[] $subscribers Batch.
	 * @return array<int, string>
	 */
	public function fake_sender( array $subscribers ) {
		$batch   = array();
		$results = array();
		foreach ( $subscribers as $s ) {
			$batch[]                  = (int) $s->id;
			$results[ (int) $s->id ] = BWPN_Lib_Push_Server::RESULT_OK;
			foreach ( $this->responses as $needle => $result ) {
				if ( false !== strpos( $s->endpoint, $needle ) ) {
					$results[ (int) $s->id ] = $result;
				}
			}
		}
		$this->sent[] = $batch;
		return $results;
	}

	/**
	 * A valid subscription with real P-256 keys.
	 *
	 * @param string $path Endpoint suffix.
	 * @param string $host Push host.
	 * @return array{endpoint: string, p256dh: string, auth: string}
	 */
	protected function subscription( $path = '', $host = 'fcm.googleapis.com' ) {
		$key     = openssl_pkey_new(
			array(
				'curve_name'       => 'prime256v1',
				'private_key_type' => OPENSSL_KEYTYPE_EC,
			)
		);
		$details = openssl_pkey_get_details( $key );
		$public  = "\x04" . str_pad( $details['ec']['x'], 32, "\0", STR_PAD_LEFT ) . str_pad( $details['ec']['y'], 32, "\0", STR_PAD_LEFT );
		return array(
			'endpoint' => 'https://' . $host . '/fcm/send/' . ( '' !== $path ? $path : wp_generate_password( 24, false ) ),
			'p256dh'   => BWPN_Subscription_Validator::base64url_encode( $public ),
			'auth'     => BWPN_Subscription_Validator::base64url_encode( random_bytes( 16 ) ),
		);
	}

	/**
	 * Inserts subscribers.
	 *
	 * @param int    $count Number.
	 * @param string $path  Endpoint prefix.
	 * @return int[] Ids.
	 */
	protected function make_subscribers( $count, $path = 'sub' ) {
		$ids = array();
		for ( $i = 0; $i < $count; $i++ ) {
			$ids[] = BWPN_Lib_Db::create_subscriber( $this->subscription( $path . '-' . $i ) );
		}
		return $ids;
	}
}
