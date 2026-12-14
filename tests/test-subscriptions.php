<?php
/**
 * Subscription validation and the REST API.
 *
 * @package BWPN
 */

/**
 * Covers the validator (SSRF allowlist, keys) and the REST routes (root cause 5).
 */
class Test_Subscriptions extends BWPN_Test_Case {

	/**
	 * REST server.
	 *
	 * @var WP_REST_Server
	 */
	private $server;

	public function set_up() {
		parent::set_up();
		global $wp_rest_server;
		$wp_rest_server = new WP_REST_Server();
		$this->server   = $wp_rest_server;
		do_action( 'rest_api_init' );
		$_SERVER['REMOTE_ADDR'] = '203.0.113.' . wp_rand( 1, 250 );
	}

	/**
	 * POSTs to a route.
	 *
	 * @param string $route Route.
	 * @param array  $body  Body.
	 * @return WP_REST_Response
	 */
	private function post( $route, array $body ) {
		$request = new WP_REST_Request( 'POST', '/bwpn/v1' . $route );
		$request->set_header( 'Content-Type', 'application/json' );
		$request->set_body( wp_json_encode( $body ) );
		return $this->server->dispatch( $request );
	}

	/**
	 * Body for a subscription.
	 *
	 * @param array $sub Subscription.
	 * @return array
	 */
	private function body( array $sub ) {
		return array(
			'endpoint'         => $sub['endpoint'],
			'keys'             => array(
				'p256dh' => $sub['p256dh'],
				'auth'   => $sub['auth'],
			),
			'content_encoding' => 'aes128gcm',
		);
	}

	public function test_validator_accepts_known_push_services() {
		foreach ( array( 'fcm.googleapis.com', 'jmt17.google.com', 'updates.push.services.mozilla.com', 'web.push.apple.com', 'wns2-par02p.notify.windows.com' ) as $host ) {
			$sub = $this->subscription( 'x', $host );
			$this->assertIsArray( BWPN_Subscription_Validator::validate( $sub['endpoint'], $sub['p256dh'], $sub['auth'] ), $host );
		}
	}

	public function test_validator_rejects_ssrf_and_bad_keys() {
		$sub = $this->subscription();
		foreach ( array( 'https://evil.example/x', 'http://fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x', 'https://user:pw@fcm.googleapis.com/x', 'https://169.254.169.254/latest' ) as $endpoint ) {
			$this->assertWPError( BWPN_Subscription_Validator::validate( $endpoint, $sub['p256dh'], $sub['auth'] ), $endpoint );
		}
		$this->assertWPError( BWPN_Subscription_Validator::validate( $sub['endpoint'], 'AAAA', $sub['auth'] ) );
		$this->assertWPError( BWPN_Subscription_Validator::validate( $sub['endpoint'], $sub['p256dh'], 'AAAA' ) );
	}

	public function test_subscribe_creates_then_refreshes() {
		$sub      = $this->subscription();
		$response = $this->post( '/subscriptions', $this->body( $sub ) );
		$this->assertSame( 201, $response->get_status() );
		$this->assertTrue( $response->get_data()['created'] );

		$again = $this->post( '/subscriptions', $this->body( $sub ) );
		$this->assertSame( 200, $again->get_status() );
		$this->assertSame( $response->get_data()['uuid'], $again->get_data()['uuid'] );
		$this->assertSame( 1, BWPN_Lib_Db::count_subscribers() );
	}

	public function test_old_endpoint_moves_the_row() {
		$old = $this->subscription( 'old' );
		$this->post( '/subscriptions', $this->body( $old ) );
		$new                  = $this->subscription( 'new' );
		$body                 = $this->body( $new );
		$body['old_endpoint'] = $old['endpoint'];
		$this->assertSame( 200, $this->post( '/subscriptions', $body )->get_status() );
		$this->assertSame( 1, BWPN_Lib_Db::count_subscribers() );
		$this->assertNotNull( BWPN_Lib_Db::get_subscriber_by_endpoint( $new['endpoint'] ) );
	}

	public function test_stale_nonce_is_ignored_on_our_routes() {
		$error  = new WP_Error( 'rest_cookie_invalid_nonce', 'Cookie check failed', array( 'status' => 403 ) );
		$GLOBALS['wp']->query_vars['rest_route'] = '/bwpn/v1/subscriptions';
		$this->assertNull( BWPN_Subscribers_Rest::ignore_stale_nonce( $error ) );
		$GLOBALS['wp']->query_vars['rest_route'] = '/wp/v2/posts';
		$this->assertWPError( BWPN_Subscribers_Rest::ignore_stale_nonce( $error ) );
	}

	public function test_rate_limit_per_ip() {
		BWPN_Settings::update( array( 'rate_limit_per_ip' => 3 ) );
		$statuses = array();
		for ( $i = 0; $i < 5; $i++ ) {
			$statuses[] = $this->post( '/subscriptions', $this->body( $this->subscription() ) )->get_status();
		}
		$this->assertSame( array( 201, 201, 201, 429, 429 ), $statuses );
	}

	public function test_rejects_unknown_hosts_and_disabled_widget() {
		$this->assertSame( 400, $this->post( '/subscriptions', $this->body( $this->subscription( 'x', 'evil.example' ) ) )->get_status() );
		BWPN_Settings::update( array( 'widget_enabled' => 0 ) );
		$this->assertSame( 403, $this->post( '/subscriptions', $this->body( $this->subscription() ) )->get_status() );
	}

	public function test_status_and_unsubscribe() {
		$sub = $this->subscription();
		$this->post( '/subscriptions', $this->body( $sub ) );
		$this->assertTrue( $this->post( '/subscriptions/status', array( 'endpoint' => $sub['endpoint'] ) )->get_data()['subscribed'] );
		$this->assertTrue( $this->post( '/subscriptions/unsubscribe', array( 'endpoint' => $sub['endpoint'] ) )->get_data()['deleted'] );
		$this->assertFalse( $this->post( '/subscriptions/status', array( 'endpoint' => $sub['endpoint'] ) )->get_data()['subscribed'] );
	}

	public function test_logged_in_user_is_linked() {
		$user = self::factory()->user->create();
		wp_set_current_user( $user );
		$sub = $this->subscription();
		$this->post( '/subscriptions', $this->body( $sub ) );
		$this->assertSame( $user, (int) BWPN_Lib_Db::get_subscriber_by_endpoint( $sub['endpoint'] )->wp_user_id );
	}

	public function test_welcome_message_is_sent_on_new_subscription() {
		BWPN_Settings::update( array( 'send_welcome_message' => 1 ) );
		$this->post( '/subscriptions', $this->body( $this->subscription() ) );
		$this->assertCount( 1, $this->sent );
	}
}
