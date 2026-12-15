<?php
/**
 * Front-end: SDK, styles and its configuration.
 *
 * @package BWPN
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Loads the browser SDK on the front end.
 */
class BWPN_Public {

	public const HANDLE = 'best-web-push-notifications';

	/**
	 * Registers hooks.
	 */
	public function register_hooks() {
		BWPN_Subscribers_Rest::register_hooks();
		add_action( 'wp_enqueue_scripts', array( $this, 'enqueue' ) );
		add_shortcode( 'bwpn_subscribe', array( __CLASS__, 'shortcode' ) );
	}

	/**
	 * [bwpn_subscribe] - an inline subscribe/unsubscribe button, for pages
	 * that prefer an explicit opt-in over the floating bell or the prompt.
	 *
	 * Attributes: label, unsubscribe_label, subscribed_text.
	 *
	 * @param array<string, string>|string $atts Attributes.
	 * @return string
	 */
	public static function shortcode( $atts ) {
		$atts = shortcode_atts(
			array(
				'label'             => __( 'Get notifications', 'best-web-push-notifications' ),
				'unsubscribe_label' => __( 'Stop notifications', 'best-web-push-notifications' ),
				'subscribed_text'   => __( 'You are subscribed.', 'best-web-push-notifications' ),
			),
			is_array( $atts ) ? $atts : array(),
			'bwpn_subscribe'
		);
		if ( ! self::should_load() ) {
			return '';
		}
		return sprintf(
			'<span class="bwpn-subscribe"><button type="button" class="bwpn-subscribe-button" data-label="%1$s" data-unsubscribe-label="%2$s" data-subscribed-text="%3$s">%1$s</button><span class="bwpn-subscribe-status" role="status"></span></span>',
			esc_attr( $atts['label'] ),
			esc_attr( $atts['unsubscribe_label'] ),
			esc_attr( $atts['subscribed_text'] )
		);
	}

	/**
	 * Whether the SDK should load on this page.
	 *
	 * @return bool
	 */
	public static function should_load() {
		$load = BWPN_Settings::bool( 'widget_enabled' ) && BWPN_Settings::has_keys() && ! BWPN_Lib_Utils::is_disabled()
			&& ! self::is_amp() && self::path_allowed();
		/**
		 * Filters whether the subscription SDK loads on the current page.
		 *
		 * @param bool $load Load.
		 */
		return (bool) apply_filters( 'bwpn_load_sdk', $load );
	}

	/**
	 * Whether this is an AMP page. AMP forbids custom scripts, so the SDK
	 * stays off there (the regular page version keeps working).
	 *
	 * @return bool
	 */
	public static function is_amp() {
		return ( function_exists( 'amp_is_request' ) && amp_is_request() )
			|| ( function_exists( 'is_amp_endpoint' ) && is_amp_endpoint() );
	}

	/**
	 * Whether the current URL is in the "Load on" list (empty list = everywhere).
	 * One path per line; a trailing * matches anything after it.
	 *
	 * @return bool
	 */
	public static function path_allowed() {
		$rules = array_filter( array_map( 'trim', preg_split( '/[\r\n]+/', BWPN_Settings::str( 'load_on' ) ) ) );
		if ( empty( $rules ) ) {
			return true;
		}
		$uri  = isset( $_SERVER['REQUEST_URI'] ) ? sanitize_text_field( wp_unslash( $_SERVER['REQUEST_URI'] ) ) : '/';
		$path = '/' . ltrim( (string) wp_parse_url( $uri, PHP_URL_PATH ), '/' );
		foreach ( $rules as $rule ) {
			$rule = '/' . ltrim( $rule, '/' );
			if ( str_ends_with( $rule, '*' ) ? str_starts_with( $path, rtrim( $rule, '*' ) ) : untrailingslashit( $path ) === untrailingslashit( $rule ) ) {
				return true;
			}
		}
		return false;
	}

	/**
	 * Base URL of the subscription REST routes.
	 *
	 * @return string
	 */
	public static function rest_base() {
		$server = trim( BWPN_Settings::str( 'server_url' ) );
		return '' !== $server ? untrailingslashit( esc_url_raw( $server ) ) : untrailingslashit( rest_url( BWPN_Subscribers_Rest::NAMESPACE ) );
	}

	/**
	 * SDK configuration. Contains no nonce: the subscription routes do not
	 * need one, so page caches can safely store it.
	 *
	 * @return array<string, mixed>
	 */
	public static function config() {
		$icon_id = BWPN_Settings::int( 'default_icon' );
		$config  = array(
			'serverUrl'              => self::rest_base(),
			'vapidPublicKey'         => BWPN_Settings::public_key(),
			'serviceWorkerUrl'       => BWPN_Service_Worker::worker_url(),
			'serviceWorkerScope'     => BWPN_Settings::scope(),
			'dialogTitle'            => BWPN_Settings::text( 'dialog_title' ),
			'dialogSubmit'           => BWPN_Settings::text( 'dialog_submit' ),
			'dialogCancel'           => BWPN_Settings::text( 'dialog_cancel' ),
			'settingsTitle'          => BWPN_Settings::text( 'settings_title' ),
			'settingsOptIn'          => BWPN_Settings::text( 'settings_opt_in' ),
			'settingsUpdateError'    => BWPN_Settings::text( 'settings_update_error' ),
			'promptIconUrl'          => $icon_id ? (string) wp_get_attachment_image_url( $icon_id, 'thumbnail' ) : '',
			'promptVisits'           => max( 1, BWPN_Settings::int( 'prompt_visits' ) ),
			'promptDelay'            => max( 0, BWPN_Settings::int( 'prompt_delay' ) ),
			'promptScroll'           => min( 100, max( 0, BWPN_Settings::int( 'prompt_scroll' ) ) ),
			'hideBellAfterSubscribe' => BWPN_Settings::bool( 'hide_bell_after_subscribe' ),
			'iosHint'                => BWPN_Settings::bool( 'ios_hint_enabled' ) ? BWPN_Settings::text( 'ios_hint_text' ) : '',
			'bellEnabled'            => BWPN_Settings::bool( 'bell_enabled' ),
			'promptNative'           => BWPN_Settings::bool( 'prompt_native' ),
			'buttonsLayout'          => 'vertical' === BWPN_Settings::str( 'buttons_layout' ) ? 'vertical' : 'horizontal',
			'settingsDenied'         => BWPN_Settings::text( 'settings_denied' ),
			'adoptLegacy'            => true,
			'loggerLevel'            => BWPN_Settings::bool( 'client_debug' ) ? 'debug' : 'error',
		);
		/**
		 * Filters the SDK configuration printed on the page.
		 *
		 * @param array<string, mixed> $config Config.
		 */
		return (array) apply_filters( 'bwpn_sdk_config', $config );
	}

	/**
	 * Enqueues the SDK.
	 */
	public function enqueue() {
		if ( ! self::should_load() ) {
			return;
		}
		$file = BWPN_PATH . 'public/js/bwpn-sdk.min.js';
		$ver  = BWPN_VERSION . ( is_readable( $file ) ? '.' . filemtime( $file ) : '' );
		wp_enqueue_style( self::HANDLE, BWPN_URL . 'public/css/bwpn-public.css', array(), BWPN_VERSION );
		wp_enqueue_script(
			self::HANDLE,
			BWPN_URL . 'public/js/bwpn-sdk.min.js',
			array(),
			$ver,
			array(
				'in_footer' => true,
				'strategy'  => 'defer',
			)
		);
		$accent = sanitize_hex_color( BWPN_Settings::str( 'accent_color' ) );
		if ( $accent ) {
			wp_add_inline_style( self::HANDLE, ':root{--bwpn-accent:' . $accent . ';}' );
		}
		wp_add_inline_script(
			self::HANDLE,
			'window.BWPNOptions = ' . wp_json_encode( self::config(), JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP ) . ';',
			'before'
		);
	}
}
