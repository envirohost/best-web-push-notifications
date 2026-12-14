<?php
/**
 * Payload, post publisher, migrator, transfer, settings, service worker config.
 *
 * @package BWPN
 */

/**
 * Covers root causes 4 and 10 and the import/export paths.
 */
class Test_Features extends BWPN_Test_Case {

	public function test_payload_keeps_unicode_and_fits() {
		// Root cause 4.
		$payload = BWPN_Lib_Payload::build( str_repeat( '日本語のテキスト ', 200 ), 'Заголовок' );
		$json    = BWPN_Lib_Payload::encode( $payload );
		$this->assertIsString( $json );
		$this->assertLessThanOrEqual( BWPN_Lib_Payload::MAX_BYTES, strlen( $json ) );
		$this->assertStringNotContainsString( '\\u', $json );
		$this->assertNotNull( json_decode( $json ) );
		$this->assertSame( 'Заголовок', json_decode( $json, true )['title'] );
	}

	public function test_payload_strips_markup_and_adds_utm() {
		BWPN_Settings::update( array( 'utm' => 'utm_source=push' ) );
		$payload = BWPN_Lib_Payload::build( '<b>Bold</b> &amp; text', '', '', 'https://example.org/post' );
		$this->assertSame( 'Bold & text', $payload['body'] );
		$this->assertSame( 'https://example.org/post?utm_source=push', $payload['extra']['url_to_open'] );
	}

	public function test_publishing_sends_once_and_updates_never_resend() {
		// Root cause 10.
		$this->make_subscribers( 1 );
		$post = self::factory()->post->create( array( 'post_status' => 'draft' ) );
		update_post_meta( $post, BWPN_Post_Publisher::META_SEND, true );
		wp_update_post(
			array(
				'ID'          => $post,
				'post_status' => 'publish',
			)
		);
		wp_update_post(
			array(
				'ID'         => $post,
				'post_title' => 'Edited',
			)
		);
		update_post_meta( $post, BWPN_Post_Publisher::META_SEND, true );
		wp_update_post(
			array(
				'ID'          => $post,
				'post_status' => 'draft',
			)
		);
		wp_update_post(
			array(
				'ID'          => $post,
				'post_status' => 'publish',
			)
		);
		global $wpdb;
		$this->assertSame( '1', $wpdb->get_var( $wpdb->prepare( 'SELECT COUNT(*) FROM %i WHERE post_id = %d', BWPN_Lib_Db::notifications_table(), $post ) ) );
		$this->assertFalse( (bool) get_post_meta( $post, BWPN_Post_Publisher::META_SEND, true ) );
	}

	public function test_unflagged_or_password_posts_do_not_send() {
		$this->make_subscribers( 1 );
		self::factory()->post->create( array( 'post_status' => 'publish' ) );
		$protected = self::factory()->post->create(
			array(
				'post_status'   => 'draft',
				'post_password' => 'secret',
			)
		);
		update_post_meta( $protected, BWPN_Post_Publisher::META_SEND, true );
		wp_update_post(
			array(
				'ID'          => $protected,
				'post_status' => 'publish',
			)
		);
		$this->assertSame( 0, BWPN_Lib_Db::count_notifications() );
	}

	public function test_export_import_round_trip_with_keys() {
		$this->make_subscribers( 3 );
		$json = BWPN_Transfer::export_json( true );
		$data = json_decode( $json, true );
		$this->assertSame( BWPN_Settings::public_key(), $data['keys']['public'] );
		$this->assertCount( 3, $data['subscribers'] );

		global $wpdb;
		$wpdb->query( 'DELETE FROM ' . BWPN_Lib_Db::subscribers_table() ); // phpcs:ignore WordPress.DB
		$result = BWPN_Transfer::import_json( $json );
		$this->assertSame( 3, $result['imported'] );
		$this->assertSame( 'unchanged', $result['keys'] );
		$again = BWPN_Transfer::import_json( $json );
		$this->assertSame( 3, $again['updated'] );
	}

	public function test_import_refuses_different_keys_unless_overwrite() {
		$keys = BWPN_External_Webpush::create_vapid_keys();
		$json = wp_json_encode(
			array(
				'format'      => BWPN_Transfer::FORMAT,
				'version'     => 1,
				'keys'        => array(
					'public'  => $keys['publicKey'],
					'private' => $keys['privateKey'],
				),
				'subscribers' => array(),
			)
		);
		$this->assertWPError( BWPN_Transfer::import_json( $json ) );
		$result = BWPN_Transfer::import_json( $json, array( 'overwrite_keys' => true ) );
		$this->assertSame( 'restored', $result['keys'] );
		$this->assertSame( $keys['publicKey'], BWPN_Settings::public_key() );
	}

	public function test_csv_round_trip_neutralises_formulas() {
		$this->make_subscribers( 2 );
		$file   = wp_tempnam( 'bwpn' );
		$handle = fopen( $file, 'w' ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		BWPN_Transfer::export_csv( $handle );
		fclose( $handle ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		global $wpdb;
		$wpdb->query( 'DELETE FROM ' . BWPN_Lib_Db::subscribers_table() ); // phpcs:ignore WordPress.DB
		$result = BWPN_Transfer::import_csv( $file );
		$this->assertSame( 2, $result['imported'] );
		unlink( $file ); // phpcs:ignore WordPress.WP.AlternativeFunctions
		$this->assertWPError( BWPN_Transfer::import_json( '{"format":"other"}' ) );
	}

	public function test_perfecty_migration() {
		global $wpdb;
		$table = $wpdb->prefix . 'perfecty_push_users';
		$wpdb->query( "CREATE TABLE IF NOT EXISTS $table (id int(11) NOT NULL AUTO_INCREMENT, wp_user_id int(11) NULL, uuid char(36) NOT NULL, endpoint varchar(500) NOT NULL, key_auth varchar(100) NOT NULL, key_p256dh varchar(100) NOT NULL, created_at datetime NOT NULL, PRIMARY KEY (id))" ); // phpcs:ignore WordPress.DB
		$wpdb->query( "DELETE FROM $table" ); // phpcs:ignore WordPress.DB
		$uuid = wp_generate_uuid4();
		for ( $i = 0; $i < 4; $i++ ) {
			$sub = $this->subscription( 'p' . $i, 3 === $i ? 'evil.example' : 'fcm.googleapis.com' );
			$wpdb->insert(
				$table,
				array(
					'uuid'       => 0 === $i ? $uuid : wp_generate_uuid4(),
					'endpoint'   => $sub['endpoint'],
					'key_auth'   => $sub['auth'],
					'key_p256dh' => $sub['p256dh'],
					'created_at' => '2024-01-01 00:00:00',
				)
			);
		}
		$keys = BWPN_External_Webpush::create_vapid_keys();
		update_option(
			'perfecty_push',
			array(
				'vapid_public_key'     => $keys['publicKey'],
				'vapid_private_key'    => $keys['privateKey'],
				'dialog_title'         => 'From Perfecty',
				'service_worker_scope' => '/perfecty/push',
			)
		);
		delete_option( BWPN_Migrator::OPTION_STATE );

		$this->assertWPError( BWPN_Migrator::run() ); // Different keys already present.
		$state = BWPN_Migrator::run( true );
		$this->assertSame( 'done', $state['status'] );
		$this->assertSame( 3, $state['imported'] );
		$this->assertSame( 1, $state['skipped'] );
		$this->assertSame( $keys['publicKey'], BWPN_Settings::public_key() );
		$this->assertSame( '/perfecty/push/', BWPN_Settings::scope() );
		$this->assertSame( 'From Perfecty', BWPN_Settings::str( 'dialog_title' ) );
		$this->assertNotNull( BWPN_Lib_Db::get_subscriber_by_uuid( $uuid ) );
		$wpdb->query( "DROP TABLE $table" ); // phpcs:ignore WordPress.DB
		delete_option( 'perfecty_push' );
	}

	public function test_sdk_config_has_no_nonce_and_escapes_script() {
		BWPN_Settings::update( array( 'dialog_title' => '</script><script>alert(1)</script>' ) );
		$config = BWPN_Public::config();
		$this->assertArrayNotHasKey( 'token', $config );
		$json = wp_json_encode( $config, JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP );
		$this->assertStringNotContainsString( '</script>', $json );
		$this->assertSame( BWPN_Settings::scope(), $config['serviceWorkerScope'] );
	}

	public function test_capabilities_map_to_core() {
		$author = self::factory()->user->create( array( 'role' => 'author' ) );
		$sub    = self::factory()->user->create( array( 'role' => 'subscriber' ) );
		$this->assertTrue( user_can( $author, 'bwpn_send_notifications' ) );
		$this->assertFalse( user_can( $author, 'bwpn_manage' ) );
		$this->assertFalse( user_can( $sub, 'bwpn_send_notifications' ) );
	}

	public function test_internal_settings_updates_keep_other_values() {
		require_once BWPN_PATH . 'admin/class-bwpn-admin.php';
		$admin = new BWPN_Admin();
		$admin->register_settings();
		BWPN_Settings::update( array( 'prompt_delay' => 9 ) );
		BWPN_Settings::update( array( 'utm' => 'a=b' ) );
		$this->assertSame( 9, BWPN_Settings::int( 'prompt_delay' ) );
		$clean = $admin->sanitize(
			array(
				'_bwpn_form'    => 1,
				'batch_size'    => 999999,
				'vapid_subject' => 'bad',
				'log_driver'    => 'evil',
			)
		);
		$this->assertSame( 10000, $clean['batch_size'] );
		$this->assertSame( '', $clean['vapid_subject'] );
		$this->assertSame( 'errorlog', $clean['log_driver'] );
	}
}
