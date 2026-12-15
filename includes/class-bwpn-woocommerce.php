<?php
/**
 * WooCommerce integration: order status notifications.
 *
 * @package BWPN
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Notifies customers when their order status changes (Settings > Notifications).
 * Only customers with an account who subscribed while logged in receive them.
 */
class BWPN_WooCommerce {

	/**
	 * Registers hooks.
	 */
	public static function register_hooks() {
		add_action( 'woocommerce_order_status_changed', array( __CLASS__, 'order_status_changed' ), 10, 4 );
	}

	/**
	 * Sends the order update.
	 *
	 * @param int    $order_id Order id.
	 * @param string $from     Old status.
	 * @param string $to       New status.
	 * @param object $order    WC_Order.
	 */
	public static function order_status_changed( $order_id, $from, $to, $order ) {
		if ( ! BWPN_Settings::bool( 'woocommerce_orders' ) || ! is_object( $order ) || ! method_exists( $order, 'get_customer_id' ) ) {
			return;
		}
		$customer = (int) $order->get_customer_id();
		/**
		 * Filters which order statuses notify the customer.
		 *
		 * @param string[] $statuses Statuses without the "wc-" prefix.
		 */
		$statuses = (array) apply_filters( 'bwpn_woocommerce_statuses', array( 'processing', 'on-hold', 'completed', 'cancelled', 'refunded' ) );
		if ( ! $customer || ! in_array( $to, $statuses, true ) ) {
			return;
		}
		$label = function_exists( 'wc_get_order_status_name' ) ? wc_get_order_status_name( $to ) : $to;
		$body  = sprintf(
			/* translators: 1: order number, 2: order status. */
			__( 'Order #%1$s is now %2$s.', 'best-web-push-notifications' ),
			method_exists( $order, 'get_order_number' ) ? $order->get_order_number() : $order_id,
			$label
		);
		$url     = method_exists( $order, 'get_view_order_url' ) ? (string) $order->get_view_order_url() : home_url( '/' );
		$payload = BWPN_Lib_Payload::build( $body, '', '', $url );
		/**
		 * Filters the order notification payload.
		 *
		 * @param array<string, mixed> $payload Payload.
		 * @param object               $order   WC_Order.
		 * @param string               $to      New status.
		 */
		$payload = (array) apply_filters( 'bwpn_woocommerce_payload', $payload, $order, $to );
		BWPN_Lib_Push_Server::notify_user( $customer, $payload );
	}
}
