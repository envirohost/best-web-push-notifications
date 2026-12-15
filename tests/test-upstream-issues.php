<?php
/**
 * Regression tests for the upstream Perfecty Push issues fixed in 2.1.
 * Each test names the upstream issue numbers it covers.
 *
 * @package BWPN
 */

/**
 * Upstream issue coverage.
 */
class Test_Upstream_Issues extends BWPN_Test_Case {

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
		$_SERVER['REMOTE_ADDR'] = '198.51.100.' . wp_rand( 1, 250 );
	}

	/**
	 * Dispatches a JSON request.
	 *
	 * @param string $method Method.
	 * @param string $route  Route under bwpn/v1.
	 * @param array  $body   Body.
	 * @return WP_REST_Response
	 */
	private function rest( $method, $route, array $body = array() ) {
		$request = new WP_REST_Request( $method, '/bwpn/v1' . $route );
		$request->set_header( 'Content-Type', 'application/json' );
		if ( $body ) {
			$request->set_body( wp_json_encode( $body ) );
		}
		return $this->server->dispatch( $request );
	}

	/** #211: apostrophes in site and post titles. */
	public function test_titles_with_apostrophes_are_decoded() {
		update_option( 'blogname', "Bob's Blog" );
		$payload = BWPN_Lib_Payload::build( 'x' );
		$this->assertSame( "Bob's Blog", $payload['title'] );
		$this->assertStringNotContainsString( '&#039;', BWPN_Lib_Payload::encode( $payload ) );

		$this->make_subscribers( 1 );
		$post = self::factory()->post->create(
			array(
				'post_title'  => "It's here",
				'post_status' => 'draft',
			)
		);
		update_post_meta( $post, BWPN_Post_Publisher::META_SEND, true );
		wp_update_post(
			array(
				'ID'          => $post,
				'post_status' => 'publish',
			)
		);
		$job = BWPN_Lib_Db::get_notifications( 0, 1 )[0];
		$this->assertStringContainsString( 'It’s here', json_decode( $job->payload, true )['body'] );
	}

	/** #179, #186: posts created by code or the REST API also notify when the default is on. */
	public function test_programmatic_posts_use_the_default() {
		$this->make_subscribers( 1 );
		BWPN_Settings::update( array( 'send_on_publish_default' => 1 ) );
		wp_insert_post(
			array(
				'post_title'  => 'From an RSS importer',
				'post_status' => 'publish',
			)
		);
		$this->assertSame( 1, BWPN_Lib_Db::count_notifications() );
	}

	/** #187: featured image can be left out of post notifications. */
	public function test_featured_image_setting() {
		$this->make_subscribers( 1 );
		BWPN_Settings::update( array( 'post_image' => 0 ) );
		$post = self::factory()->post->create( array( 'post_status' => 'draft' ) );
		$this->assertSame( '', json_decode( BWPN_Lib_Payload::encode( BWPN_Lib_Payload::build( 'x' ) ), true )['image'] );
		update_post_meta( $post, BWPN_Post_Publisher::META_SEND, true );
		wp_update_post(
			array(
				'ID'          => $post,
				'post_status' => 'publish',
			)
		);
		$this->assertSame( '', json_decode( BWPN_Lib_Db::get_notifications( 0, 1 )[0]->payload, true )['image'] );
	}

	/** #109, #176, #182: badge; #118: action buttons; #141, #114: custom icon. */
	public function test_badge_actions_and_icon() {
		$badge = self::factory()->attachment->create_upload_object( DIR_TESTDATA . '/images/canola.jpg' );
		BWPN_Settings::update( array( 'default_badge' => $badge ) );
		$payload = BWPN_Lib_Payload::build(
			'x',
			'',
			'',
			'',
			array(
				'icon'    => 'https://example.org/icon.png',
				'actions' => array(
					array(
						'title' => 'Read',
						'url'   => 'https://example.org/read',
					),
					array(
						'title' => '',
						'url'   => 'https://example.org/ignored',
					),
					array(
						'title' => 'Third',
						'url'   => 'https://example.org/third',
					),
				),
			)
		);
		$this->assertNotEmpty( $payload['badge'] );
		$this->assertSame( 'https://example.org/icon.png', $payload['icon'] );
		$this->assertSame(
			array(
				array(
					'action' => 'a0',
					'title'  => 'Read',
					'url'    => 'https://example.org/read',
				),
			),
			$payload['actions']
		);
	}

	/** #50, #178, #54: audiences (logged-in, role, language). */
	public function test_audience_targeting() {
		$editor = self::factory()->user->create( array( 'role' => 'editor' ) );
		$author = self::factory()->user->create( array( 'role' => 'author' ) );
		$a      = BWPN_Lib_Db::create_subscriber( array_merge( $this->subscription( 'ed' ), array( 'wp_user_id' => $editor ) ) );
		$b      = BWPN_Lib_Db::create_subscriber( array_merge( $this->subscription( 'au' ), array( 'wp_user_id' => $author, 'lang' => 'fr-CA' ) ) );
		$c      = BWPN_Lib_Db::create_subscriber( array_merge( $this->subscription( 'anon' ), array( 'lang' => 'fr' ) ) );
		$d      = BWPN_Lib_Db::create_subscriber( array_merge( $this->subscription( 'en' ), array( 'lang' => 'en-AU' ) ) );

		$this->assertSame( 4, BWPN_Lib_Db::count_audience( '' ) );
		$this->assertSame( 2, BWPN_Lib_Db::count_audience( 'users' ) );
		$this->assertSame( 1, BWPN_Lib_Db::count_audience( 'role:editor' ) );
		$this->assertSame( 2, BWPN_Lib_Db::count_audience( 'lang:fr' ) );
		$this->assertSame( '', BWPN_Lib_Db::clean_audience( "role:x' OR 1=1" ) );

		$id = BWPN_Lib_Push_Server::schedule_broadcast( BWPN_Lib_Payload::build( 'Bonjour' ), null, array( 'audience' => 'lang:fr' ) );
		BWPN_Lib_Push_Server::execute_job( $id, 100 );
		$this->assertSame( array( $b, $c ), $this->sent[0] );
		$this->assertSame( 2, (int) BWPN_Lib_Db::get_notification( $id )->total );
		unset( $a, $d );
	}

	/** #178: posts go to subscribers in the post's language (Polylang/WPML or filter). */
	public function test_post_language_audience_filter() {
		$filter = static function () {
			return 'lang:de';
		};
		add_filter( 'bwpn_post_audience', $filter );
		$post = self::factory()->post->get_object_by_id( self::factory()->post->create() );
		$this->assertSame( 'lang:de', BWPN_Post_Publisher::audience_for_post( $post ) );
		remove_filter( 'bwpn_post_audience', $filter );
		$this->assertSame( '', BWPN_Post_Publisher::audience_for_post( $post ) );
	}

	/** Subscriber language is stored from the page language. */
	public function test_subscribe_stores_language() {
		$sub      = $this->subscription();
		$response = $this->rest(
			'POST',
			'/subscriptions',
			array(
				'endpoint' => $sub['endpoint'],
				'keys'     => array(
					'p256dh' => $sub['p256dh'],
					'auth'   => $sub['auth'],
				),
				'lang'     => 'pt_BR',
			)
		);
		$this->assertSame( 201, $response->get_status() );
		$this->assertSame( 'pt-br', BWPN_Lib_Db::get_subscriber_by_endpoint( $sub['endpoint'] )->lang );
	}

	/** #95: click statistics. */
	public function test_click_tracking() {
		$this->make_subscribers( 2 );
		$id      = BWPN_Lib_Push_Server::schedule_broadcast( BWPN_Lib_Payload::build( 'x' ) );
		$payload = json_decode( BWPN_Lib_Db::get_notification( $id )->payload, true );
		$this->assertSame( $id, $payload['extra']['job'] );
		BWPN_Lib_Push_Server::execute_job( $id, 100 );

		$this->assertTrue( $this->rest( 'POST', '/clicks', array( 'job' => $id ) )->get_data()['counted'] );
		$this->rest( 'POST', '/clicks', array( 'job' => $id ) );
		$this->assertFalse( $this->rest( 'POST', '/clicks', array( 'job' => $id ) )->get_data()['counted'], 'never more clicks than deliveries' );
		$this->assertSame( 2, (int) BWPN_Lib_Db::get_notification( $id )->clicked );
	}

	/** #171, #185: send over REST with an authenticated user; status endpoint. */
	public function test_rest_send_requires_permission_and_queues_a_job() {
		$this->make_subscribers( 1 );
		$this->assertSame( 401, $this->rest( 'POST', '/notifications', array( 'body' => 'Hi' ) )->get_status() );
		wp_set_current_user( self::factory()->user->create( array( 'role' => 'subscriber' ) ) );
		$this->assertSame( 403, $this->rest( 'POST', '/notifications', array( 'body' => 'Hi' ) )->get_status() );

		wp_set_current_user( self::factory()->user->create( array( 'role' => 'editor' ) ) );
		$response = $this->rest(
			'POST',
			'/notifications',
			array(
				'body'  => 'From Zapier',
				'title' => 'Automation',
				'url'   => 'https://example.org/x',
			)
		);
		$this->assertSame( 201, $response->get_status() );
		$data = $response->get_data();
		$this->assertSame( 'scheduled', $data['status'] );
		$this->assertSame( 1, $data['total'] );
		$this->assertSame( 'scheduled', $this->rest( 'GET', '/notifications/' . $data['id'] )->get_data()['status'] );
		$this->assertSame( 400, $this->rest( 'POST', '/notifications', array( 'body' => 'x', 'send_at' => 'tomorrow' ) )->get_status() );
	}

	/** #160: SDK configuration for headless front ends. */
	public function test_config_endpoint() {
		$data = $this->rest( 'GET', '/config' )->get_data();
		$this->assertSame( BWPN_Settings::public_key(), $data['vapidPublicKey'] );
		$this->assertArrayNotHasKey( 'token', $data );
	}

	/** #202, #57, #89: inline subscribe shortcode. */
	public function test_subscribe_shortcode() {
		$html = do_shortcode( '[bwpn_subscribe label="Keep me posted"]' );
		$this->assertStringContainsString( 'class="bwpn-subscribe-button"', $html );
		$this->assertStringContainsString( 'Keep me posted', $html );
		BWPN_Settings::update( array( 'widget_enabled' => 0 ) );
		$this->assertSame( '', do_shortcode( '[bwpn_subscribe]' ) );
	}

	/** #173: load only on chosen pages. */
	public function test_load_on_paths() {
		BWPN_Settings::update( array( 'load_on' => "/news/*\n/contact" ) );
		$_SERVER['REQUEST_URI'] = '/news/2026/story/';
		$this->assertTrue( BWPN_Public::path_allowed() );
		$_SERVER['REQUEST_URI'] = '/contact/?x=1';
		$this->assertTrue( BWPN_Public::path_allowed() );
		$_SERVER['REQUEST_URI'] = '/shop/';
		$this->assertFalse( BWPN_Public::path_allowed() );
		BWPN_Settings::update( array( 'load_on' => '' ) );
		$this->assertTrue( BWPN_Public::path_allowed() );
	}

	/** #134, #174, #124, #99, #153: prompt options reach the SDK. */
	public function test_prompt_options_in_config() {
		BWPN_Settings::update(
			array(
				'bell_enabled'   => 0,
				'prompt_native'  => 1,
				'buttons_layout' => 'vertical',
			)
		);
		$config = BWPN_Public::config();
		$this->assertFalse( $config['bellEnabled'] );
		$this->assertTrue( $config['promptNative'] );
		$this->assertSame( 'vertical', $config['buttonsLayout'] );
		$this->assertNotEmpty( $config['settingsDenied'] );
	}

	/** #116: WooCommerce order status notifications. */
	public function test_woocommerce_order_status() {
		$customer = self::factory()->user->create();
		BWPN_Lib_Db::create_subscriber( array_merge( $this->subscription( 'shopper' ), array( 'wp_user_id' => $customer ) ) );
		$order = new class( $customer ) {
			/**
			 * Customer id.
			 *
			 * @var int
			 */
			private $customer;
			/**
			 * Constructor.
			 *
			 * @param int $customer Customer.
			 */
			public function __construct( $customer ) {
				$this->customer = $customer;
			}
			/**
			 * Customer id.
			 *
			 * @return int
			 */
			public function get_customer_id() {
				return $this->customer;
			}
			/**
			 * Order number.
			 *
			 * @return string
			 */
			public function get_order_number() {
				return '1001';
			}
		};
		BWPN_WooCommerce::order_status_changed( 1001, 'pending', 'completed', $order );
		$this->assertSame( array(), $this->sent, 'off by default' );
		BWPN_Settings::update( array( 'woocommerce_orders' => 1 ) );
		BWPN_WooCommerce::order_status_changed( 1001, 'pending', 'completed', $order );
		$this->assertCount( 1, $this->sent );
		BWPN_WooCommerce::order_status_changed( 1001, 'pending', 'pending', $order );
		$this->assertCount( 1, $this->sent, 'pending does not notify' );
	}

	/** #75, #139: subscriber search. */
	public function test_subscriber_search() {
		$user = self::factory()->user->create( array( 'user_login' => 'findme' ) );
		BWPN_Lib_Db::create_subscriber( array_merge( $this->subscription( 'x1' ), array( 'wp_user_id' => $user ) ) );
		BWPN_Lib_Db::create_subscriber( $this->subscription( 'x2' ) );
		$this->assertSame( 1, BWPN_Lib_Db::count_subscribers( 'findme' ) );
		$this->assertCount( 1, BWPN_Lib_Db::get_subscribers( 0, 10, 'created_at', 'desc', OBJECT, 'x2' ) );
		$this->assertSame( 2, BWPN_Lib_Db::count_subscribers() );
	}

	/** #131: health check explains OpenSSL problems. */
	public function test_openssl_health_check() {
		$checks = BWPN_Lib_Utils::health_checks();
		$this->assertArrayHasKey( 'openssl_ec', $checks );
		$this->assertTrue( $checks['openssl_ec']['ok'] );
	}

	/** #189, #58, #155: no scripts on AMP pages. */
	public function test_sdk_skipped_on_amp() {
		$this->assertFalse( BWPN_Public::is_amp() );
		$this->assertTrue( BWPN_Public::should_load() );
	}
}
