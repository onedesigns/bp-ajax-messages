<?php
/*
Plugin Name: BuddyPress AJAX Messages
Plugin URI:  https://www.onedesigns.com/plugins/bp-ajax-messages
Description: Turns the BuddyPress Favorite system into a Like system
Version:     1.0.0
Author:      One Designs
Author URI:  https://www.onedesigns.com/

License:     GNU General Public License v2.0
License URI: license.txt
Domain Path: /languages
Text Domain: bpajaxchat
*/

// Exit if accessed directly.
defined( 'ABSPATH' ) || exit;

class BP_AJAX_Messages {
	
	private $instance = null;
	
	public function __construct() {
		if( is_null( $this->instance ) ) {
			add_filter( 'heartbeat_settings', array( __CLASS__, 'set_heartbeat_interval' ) );
			
			add_action( 'bp_enqueue_scripts', array( __CLASS__, 'enqueue_scripts' ) );
			
			add_filter( 'heartbeat_received', array( __CLASS__, 'get_new_messages' ),    10, 2 );
			
			add_action( 'heartbeat_received', array( __CLASS__, 'get_thread_messages' ), 10, 2 );
			
			add_action( 'heartbeat_received', array( __CLASS__, 'send_reply' ),          10, 2 );
			
			add_action( 'heartbeat_received', array( __CLASS__, 'thread_markread' ),     10, 2 );
			
			add_action( 'heartbeat_received', array( __CLASS__, 'get_message_threads' ), 10, 2 );
			
			add_action( 'heartbeat_received', array( __CLASS__, 'get_members_list' ), 10, 2 );
			
			add_action( 'heartbeat_received', array( __CLASS__, 'get_groups_list' ), 10, 2 );
			
			add_filter( 'bp_get_message_thread_subject', array( __CLASS__, 'filter_message_thread_subject' ) );
			
			add_filter( 'bp_get_message_thread_subject', 'wp_filter_nohtml_kses', 1 );
			
			remove_filter( 'bp_get_message_thread_subject', 'wp_filter_kses', 1 );
			
			add_filter( 'messages_message_content_before_save', 'wp_filter_nohtml_kses', 1 );
			
			remove_filter( 'messages_message_content_before_save', 'wp_filter_kses',     1 );
			
			remove_action( 'messages_message_sent', 'bp_messages_message_sent_add_notification' );
			
			remove_action( 'messages_message_sent', 'messages_notification_new_message' );
			
			remove_action( 'bp_notification_settings', 'messages_screen_notification_settings', 2 );
			
			$this->instance = $this;
		}

		return $this->instance;
	}
	
	public static function set_heartbeat_interval( $settings ) {
		if( ! is_user_logged_in() || is_admin() ) {
			return $settings;
		}
		
		$settings['interval'] = 15;
		
		return $settings;
	}
	
	public static function enqueue_scripts() {
		if( ! is_user_logged_in() || bp_is_user_messages() ) {
			return;
		}
		
		wp_enqueue_style( 'bp-ajax-messages', plugins_url( 'css/bp-ajax-messages.css', __FILE__ ), false, null );
		
		wp_enqueue_script( 'bp-ajax-messages', plugins_url( 'js/bp-ajax-messages.js', __FILE__ ), array( 'jquery', 'heartbeat', 'jquery-ui-draggable', 'jquery-ui-sortable', 'jquery-ui-droppable' ), null, true );
		
		wp_localize_script( 'bp-ajax-messages', 'bp_ajax_messages_args', apply_filters( 'bp_ajax_messages_args', array(
			'ajaxurl'               => admin_url( 'admin-ajax.php' ),
			'user_id'               => bp_loggedin_user_id(),
			'thread_base'           => bp_loggedin_user_domain() . bp_get_messages_slug() . '/view/',
			'compose_label'         => __( 'Compose', 'bpajaxchat' ),
			'send_to_placeholder'   => __( 'Send to', 'bpajaxchat' ),
			'loading_messages'      => __( 'Loading messages &#8230;', 'bpajaxchat' ),
			'loading_recent'        => __( 'Loading recent conversations &#8230;', 'bpajaxchat' ),
			'loading_starred'       => __( 'Loading starred conversations &#8230;', 'bpajaxchat' ),
			'loading_friends'       => __( 'Loading friends list &#8230;', 'bpajaxchat' ),
			'loading_members'       => __( 'Loading members list &#8230;', 'bpajaxchat' ),
			'loading_more_members'  => __( 'Loading more members &#8230;', 'bpajaxchat' ),
			'loading_groups'        => __( 'Loading groups list &#8230;', 'bpajaxchat' ),
			'last_active'           => __( 'active %s', 'bpajaxchat'),
			'member_count_singular' => __( '%s member', 'bpajaxchat'),
			'member_count_plural'   => __( '%s members', 'bpajaxchat'),
			'search_threads'        => __( 'Search conversations &#8230;', 'bpajaxchat' ),
			'search_friends'        => __( 'Search friends &#8230;', 'bpajaxchat' ),
			'search_members'        => __( 'Search members &#8230;', 'bpajaxchat' ),
			'search_groups'         => __( 'Search groups &#8230;', 'bpajaxchat' ),
			'search_limit'          => apply_filters( 'bp_autocomplete_max_results', 10 ),
			'reply_placeholder'     => __( 'Type a message &#8230;', 'bpajaxchat' ),
			'subject_placeholder'   => __( 'Conversation name', 'bpajaxchat' ),
			'messenger_icon'        => '<i class="fa fa-comments-o"></i>',
			'loading_icon'          => '<i class="fa fa-spinner fa-pulse"></i>',
			'compose_icon'          => '<i class="fa fa-pencil-square-o"></i>',
			'close_icon'            => '<i class="fa fa-close"></i>',
			'settings_icon'         => '<i class="fa fa-cog"></i>',
			'back_btn_icon'         => '<i class="fa fa-angle-left"></i>',
			'back_btn_label'        => __( 'Back', 'bpajaxchat' ),
			'nonce'                 => wp_create_nonce( 'messages_send_message' ),
			'emoji_url'             => apply_filters( 'emoji_svg_url', 'https://s.w.org/images/core/emoji/2/svg/' ),
			'emoji_ext'             => apply_filters( 'emoji_svg_ext', '.svg' ),
			'persistent_cache'      => wp_using_ext_object_cache() ? true : false,
		) ) );
	}
	
	public static function get_new_messages( $response = array(), $data = array() ) {
		$query = BP_Messages_Thread::get_current_threads_for_user( array(
			'user_id' => bp_loggedin_user_id(),
			'box'     => 'inbox',
			'type'    => 'unread',
		) );
		
		if( ! $query ) {
			return $response;
		}
		
		$threads = array();
		
		foreach( $query['threads'] as $thread ) {
			$thread_id = (int) $thread->thread_id;
			
			$threads[ $thread_id ] = $thread;
		}
		
		foreach( $threads as $key => $thread ) {
			$threads[$key]->subject = $thread->messages[0]->subject;
			
			foreach( $thread->messages as $i => $message ) {
				global $wpsmiliestrans;
				
				if( ! empty( $wpsmiliestrans ) && array_key_exists( $message->message, $wpsmiliestrans ) ) {
					$threads[$key]->messages[$i]->message = $wpsmiliestrans[ $message->message ];
					$threads[$key]->messages[$i]->type = 'emoji';
				} else {
					$regex = '/(&#x[2-3][0-9a-f]{3};|&#x1f[1-6][0-9a-f]{2};)/';
					$matches = array();
					preg_match_all( $regex, $message->message, $matches );
					
					if( ! empty( $matches ) && ! empty( $matches[1] ) && 1 == count( $matches[1] ) && $matches[1][0] == $message->message ) {
						$threads[$key]->messages[$i]->type = 'emoji';
					} else {
						$threads[$key]->messages[$i]->message = apply_filters( 'bp_get_the_thread_message_content', $message->message );
						$threads[$key]->messages[$i]->type    = 'text';
					}
				}
			}
			
			foreach( $thread->recipients as $user_id => $user ) {
				$user = get_userdata( $user_id );
				
				$threads[$key]->recipients[$user_id]->avatar = bp_core_fetch_avatar( array(
					'item_id' => $user->ID,
					'type'    => 'thumb',
					'width'   => 48,
					'height'  => 48,
					'email'   => $user->user_email,
				) );
				
				$threads[$key]->recipients[$user_id]->display_name = bp_core_get_user_displayname( $user_id );
				
				$threads[$key]->recipients[$user_id]->permalink    = bp_core_get_user_domain( $user_id );
			}
			
			if( $thread->last_sender_id == bp_loggedin_user_id() ) {
				foreach( array_reverse( $thread->messages, true ) as $i => $message ) {
					if( $message->sender_id != bp_loggedin_user_id() ) {
						$threads[$key]->last_message_id      = $message->id;
						$threads[$key]->last_message_date    = $message->date_sent;
						$threads[$key]->last_sender_id       = $message->sender_id;
						$threads[$key]->last_message_subject = $message->subject;
						$threads[$key]->last_message_content = $message->message;
						
						break;
					}
				}
			}
		}
		
		$response['bp_messages_newest_messages'] = array(
			'threads' => $threads,
			'nonce'   => wp_create_nonce( 'messages_send_message' ),
		);
		
		return $response;
	}
	
	public static function get_thread_messages( $response = array(), $data = array() ) {
		if( empty( $data['bp_ajax_messages_get_thread'] ) || empty( $data['bp_ajax_messages_get_thread']['thread_id'] ) ) {
			return $response;
		}
		
		$thread_id = (int) $data['bp_ajax_messages_get_thread']['thread_id'];
		
		if( isset( $response['bp_messages_newest_messages'] ) && isset( $response['bp_messages_newest_messages']['threads'] ) && isset( $response['bp_messages_newest_messages']['threads'][$thread_id] ) ) {
			$response['bp_ajax_messages_get_thread'] = $response['bp_messages_newest_messages']['threads'][$thread_id];
			
			return $response;
		}
		
		$thread = new BP_Messages_Thread( $thread_id );
		
		if( $thread ) {
			foreach( $thread->messages as $key => $message ) {
				global $wpsmiliestrans;
			
				if( ! empty( $wpsmiliestrans ) && array_key_exists( $message->message, $wpsmiliestrans ) ) {
					$thread->messages[$key]->message = $wpsmiliestrans[ $message->message ];
					$thread->messages[$key]->type = 'emoji';
				} else {
					$regex = '/(&#x[2-3][0-9a-f]{3};|&#x1f[1-6][0-9a-f]{2};)/';
					$matches = array();
					preg_match_all( $regex, $message->message, $matches );
					
					if( ! empty( $matches ) && ! empty( $matches[1] ) && 1 == count( $matches[1] ) && $matches[1][0] == $message->message ) {
						$thread->messages[$key]->type = 'emoji';
					} else {
						$thread->messages[$key]->message = apply_filters( 'bp_get_the_thread_message_content', $message->message );
						$thread->messages[$key]->type    = 'text';
					}
				}
			}
			
			foreach( $thread->recipients as $user_id => $user ) {
				$user = get_userdata( $user_id );
				
				$thread->recipients[$user_id]->avatar = bp_core_fetch_avatar( array(
					'item_id' => $user->ID,
					'type'    => 'thumb',
					'width'   => 48,
					'height'  => 48,
					'email'   => $user->user_email,
				) );
				
				$thread->recipients[$user_id]->display_name = bp_core_get_user_displayname( $user_id );
			}
			
			if( $thread->last_sender_id == bp_loggedin_user_id() ) {
				foreach( array_reverse( $thread->messages, true ) as $message ) {
					if( $message->sender_id != bp_loggedin_user_id() ) {
						$thread->last_message_id      = $message->id;
						$thread->last_message_date    = $message->date_sent;
						$thread->last_sender_id       = $message->sender_id;
						$thread->last_message_subject = $message->subject;
						$thread->last_message_content = $message->message;
						
						break;
					}
				}
			}
			
			if( $thread->unread_count ) {
				if( ! isset( $data['bp_ajax_thread_markread'] ) ) {
					$data['bp_ajax_thread_markread'] = array();
				}
				
				$data['bp_ajax_thread_markread'][] = $thread->thread_id;
				
				$thread->unread_count = 0;
				
				$thread->recipients[ bp_loggedin_user_id() ]->unread_count = 0;
			}
			
			$response['bp_ajax_messages_get_thread'] = $thread;
		} else {
			$response['bp_ajax_messages_get_thread'] = json_encode( array(
				'error' => -1,
			) );
		}
		
		return $response;
	}
	
	public static function send_reply( $response = array(), $data = array() ) {
		if( empty( $data['bp_ajax_messages_send_reply'] ) ) {
			return $response;
		}
		
		if( ! wp_verify_nonce( $data['bp_ajax_messages_send_reply']['_wpnonce'], 'messages_send_message' ) ) {
			return $response;
		}
		
		$response['bp_ajax_messages_send_reply'] = array();
		
		$queue = $data['bp_ajax_messages_send_reply']['messages'];
		
		foreach( $queue as $message ) {
			if( isset( $message['thread_id'] ) ) {
				$result = messages_new_message( array(
					'thread_id' => (int) $message['thread_id'],
					'content'   => $message['content'],
				) );
			} else {
				if( ! isset( $message['subject'] ) || empty( $message['subject'] ) ) {
					$recipients = array();
					
					foreach( $message['recipients'] as $recipient ) {
						$recipients[] = esc_html( bp_core_get_user_displayname( $recipient ) );
					}
					
					$message['subject']  = sprintf( '<!-- BP AJAX Messages Autogen Subject [[%s]] -->', join( ', ', $recipients ) );
					$message['subject'] .= __( 'Conversation between %s and you', 'bpajaxchat' );
				}
				
				$result = messages_new_message( array(
					'thread_id'  => false,
					'recipients' => (array) $message['recipients'],
					'subject'    => $message['subject'],
					'content'    => $message['content'],
				) );
			}
			
			if( ! empty( $result ) ) {
				$thread = new BP_Messages_Thread( $result );
				
				if( ! isset( $data['bp_ajax_thread_markread'] ) ) {
					$data['bp_ajax_thread_markread'] = array();
				}
				
				if( ! in_array( $thread->thread_id, $data['bp_ajax_thread_markread'] ) ) {
					$data['bp_ajax_thread_markread'][] = $thread->thread_id;
				}
				
				$content = $thread->last_message_content;
				
				global $wpsmiliestrans;
			
				if( ! empty( $wpsmiliestrans ) && array_key_exists( $content, $wpsmiliestrans ) ) {
					$content = $wpsmiliestrans[ $content ];
					$type = 'emoji';
				} else {
					$regex = '/(&#x[2-3][0-9a-f]{3};|&#x1f[1-6][0-9a-f]{2};)/';
					$matches = array();
					preg_match_all( $regex, $content, $matches );
					
					if( ! empty( $matches ) && ! empty( $matches[1] ) && 1 == count( $matches[1] ) && $matches[1][0] == $content ) {
						$type = 'emoji';
					} else {
						$content = apply_filters( 'bp_get_the_thread_message_content', $content );
						$type    = 'text';
					}
				}
				
				if( isset( $message['thread_id'] ) ) {
					$response['bp_ajax_messages_send_reply'][] = array(
						'thread_id' => $thread->thread_id,
						'id'        => $thread->last_message_id,
						'sender_id' => $thread->last_sender_id,
						'message'   => $content,
						'date_sent' => $thread->last_message_date,
						'type'      => $type,
					);
				} else {
					if( 1 == count( $message['recipients'] ) && ! isset( $message['subject'] ) ) {
						$sender_id = bp_loggedin_user_id();
						$recipient = $message['recipients'][0];
						
						if( bp_is_username_compatibility_mode() ) {
							$recipient_id = bp_core_get_userid( urldecode( $recipient ) );
						} else {
							$recipient_id = bp_core_get_userid_from_nicename( $recipient );
						}
						
						$sender_default_conversations = bp_get_user_meta( $sender_id, 'bp_ajax_messages_default_conversations', true );
						
						if( empty( $sender_default_conversations ) ) {
							$sender_default_conversations = array();
						}
						
						$sender_default_conversations[ $recipient_id ] = $thread->thread_id;
						
						bp_update_user_meta( $sender_id, 'bp_ajax_messages_default_conversations', $sender_default_conversations );
						
						$recipient_default_conversations = bp_get_user_meta( $recipient_id, 'bp_ajax_messages_default_conversations', true );
						
						if( empty( $recipient_default_conversations ) ) {
							$recipient_default_conversations = array();
						}
						
						$recipient_default_conversations[ $sender_id ] = $thread->thread_id;
						
						bp_update_user_meta( $recipient_id, 'bp_ajax_messages_default_conversations', $recipient_default_conversations );
					}
					
					$response['bp_ajax_messages_send_reply'][] = array(
						'thread_id'  => $thread->thread_id,
						'id'         => $thread->last_message_id,
						'sender_id'  => $thread->last_sender_id,
						'message'    => $content,
						'date_sent'  => $thread->last_message_date,
						'type'       => $type,
						'recipients' => $message['recipients'],
					);
				}
			} else {
				$response['bp_ajax_messages_send_reply'][] = array(
					'error' => -1,
				);
			}
		}
	
		return $response;
	}
	
	public static function thread_markread( $response = array(), $data = array() ) {
		if( empty( $data['bp_ajax_thread_markread'] ) ) {
			return $response;
		}
		
		foreach( $data['bp_ajax_thread_markread'] as $key => $thread_id ) {
			BP_Messages_Thread::mark_as_read( (int) $thread_id );
		}
		
		$response['bp_ajax_thread_markread'] = $data['bp_ajax_thread_markread'];
		
		return $response;
	}
	
	public static function get_message_threads( $response = array(), $data = array() ) {
		if( ! isset( $data['bp_ajax_messages_get_message_threads'] ) ) {
			return $response;
		}
		
		$query_args = array(
			'user_id' => bp_loggedin_user_id(),
			'box'     => $data['bp_ajax_messages_get_message_threads']['box'],
			'type'    => 'all',
			'limit'   => (int) $data['bp_ajax_messages_get_message_threads']['limit'],
			'page'    => (int) $data['bp_ajax_messages_get_message_threads']['page'],
		);
		
		if( 'starred' == $query_args['box'] ) {
			$query_args['meta_query'] = array( array(
				'key'   => 'starred_by_user',
				'value' => bp_loggedin_user_id(),
			) );
		}
		
		if( ! empty( $data['bp_ajax_messages_get_message_threads']['search_terms'] ) ) {
			$query_args['search_terms'] = $data['bp_ajax_messages_get_message_threads']['search_terms'];
		}
		
		$query = BP_Messages_Thread::get_current_threads_for_user( $query_args );
		
		if( $query ) {
			$threads = $query['threads'];
			
			foreach( $threads as $key => $thread ) {
				$last_sender_id = $thread->last_sender_id;
				
				$threads[$key]->permalink = esc_url( bp_get_message_thread_view_link( $thread->thread_id ) );
				
				if( $thread->last_sender_id == bp_loggedin_user_id() ) {
					$threads[$key]->messages = array_reverse( $thread->messages );
					
					foreach( $thread->messages as $message ) {
						if( $message->sender_id != bp_loggedin_user_id() ) {
							$threads[$key]->last_message_id      = $message->id;
							$threads[$key]->last_message_date    = $message->date_sent;
							$threads[$key]->last_sender_id       = $message->sender_id;
							$threads[$key]->last_message_subject = $message->subject;
							
							break;
						}
					}
				}
				
				foreach( $thread->recipients as $user_id => $user ) {
					$user = get_userdata( $user_id );
					
					$threads[$key]->recipients[$user_id]->avatar = bp_core_fetch_avatar( array(
						'item_id' => $user->ID,
						'type'    => 'thumb',
						'width'   => 48,
						'height'  => 48,
						'email'   => $user->user_email,
					) );
					
					$threads[$key]->recipients[$user_id]->display_name = bp_core_get_user_displayname( $user_id );
					
					$threads[$key]->recipients[$user_id]->permalink    = bp_core_get_user_domain( $user_id );
				}
				
				if( false !== strpos( $thread->last_message_subject, '<!-- BP AJAX Messages Autogen Subject' ) ) {
					if( count( $thread->recipients ) > 2 ) {
						$display_names = array();
						
						foreach( $thread->recipients as $recipient ) {
							if( $recipient->user_id == bp_loggedin_user_id() ) {
								continue;
							}
							
							$display_names[] = esc_html( $recipient->display_name );
						}
						
						$threads[$key]->last_message_subject = sprintf( $subject, join( ', ', $display_names ) );
					} else {
						$threads[$key]->last_message_subject = '';
					}
				} else {
					if( 0 === strpos( $thread->last_message_subject, 'Re: ' ) ) {
						$threads[$key]->last_message_subject = substr( $thread->last_message_subject, 4 );
					}
					
					$threads[$key]->last_message_subject = apply_filters( 'bp_get_message_thread_subject', $thread->last_message_subject );
				}
				
				$user = get_userdata( $thread->last_sender_id );
				
				$threads[$key]->last_sender_avatar = bp_core_fetch_avatar( array(
					'item_id' => $user->ID,
					'type'    => 'thumb',
					'width'   => 48,
					'height'  => 48,
					'email'   => $user->user_email,
				) );
				
				$threads[$key]->last_sender_display_name = bp_core_get_user_displayname( $user->ID );
				$threads[$key]->last_sender_permalink = bp_core_get_user_domain( $user->ID );
				
				$threads[$key]->chat_icon    = count( $thread->recipients ) > 2 ? '<i class="fa fa-users"></i>' : '';
				$threads[$key]->status_icon  = $last_sender_id == bp_loggedin_user_id() ? ( $thread->recipients[(int) $thread->last_sender_id]->unread_count ? '<i class="fa fa-reply"></i>' : '<i class="fa fa-check"></i>' ) : '';
				
				$threads[$key]->last_message_content = apply_filters( 'bp_get_the_thread_message_content', $thread->last_message_content );
				$threads[$key]->last_message_content = strip_tags( $thread->last_message_content );
				
				$threads[$key]->last_message_timestamp  = strtotime( $thread->last_message_date );
				$threads[$key]->last_message_time_since = date( 'h:i a', $thread->last_message_timestamp );
			}
			
			$response['bp_ajax_messages_message_threads'] = array(
				'box'           => $data['bp_ajax_messages_get_message_threads']['box'],
				'threads'       => $threads,
				'max_num_pages' => ceil( (int) $query['total'] / (int) $data['bp_ajax_messages_get_message_threads']['limit'] ),
			);
			
			if( ! empty( $data['bp_ajax_messages_get_message_threads']['search_terms'] ) ) {
				$response['bp_ajax_messages_message_threads']['from_search']   = true;
				$response['bp_ajax_messages_message_threads']['max_num_pages'] = 1;
				$response['bp_ajax_messages_message_threads']['search_terms']  = $data['bp_ajax_messages_get_message_threads']['search_terms'];
			}
		}
		
		return $response;
	}
	
	public static function get_members_list( $response = array(), $data = array() ) {
		if( ! isset( $data['bp_ajax_messages_get_members_list'] ) ) {
			return $response;
		}
		
		$query_args = array(
			'type'     => 'active',
			'per_page' => $data['bp_ajax_messages_get_members_list']['limit'],
			'page'     => $data['bp_ajax_messages_get_members_list']['page'],
		);
		
		if( isset( $data['bp_ajax_messages_get_members_list']['friends'] ) && $data['bp_ajax_messages_get_members_list']['friends'] ) {
			$query_args['user_id'] = bp_loggedin_user_id();
		} else {
			$query_args['exclude'] = bp_loggedin_user_id();
		}
		
		if( ! empty( $data['bp_ajax_messages_get_members_list']['search_terms'] ) ) {
			$query_args['type']            = 'alphabetical';
			$query_args['search_terms']    = $data['bp_ajax_messages_get_members_list']['search_terms'];
			$query_args['search_wildcard'] = 'right';
			$query_args['count_total']     = '';
			
			if( isset( $data['bp_ajax_messages_get_members_list']['from_compose'] ) && $data['bp_ajax_messages_get_members_list']['from_compose'] ) {
				$query_args['user_id'] = bp_loggedin_user_id();
			}
		}
		
		if( isset( $data['bp_ajax_messages_get_members_list']['group'] ) && $data['bp_ajax_messages_get_members_list']['group'] ) {
			$query = new BP_Group_Member_Query( array_merge( $query_args, array(
				'group_id'   => groups_get_id( $data['bp_ajax_messages_get_members_list']['group'] ),
				'group_role' => array( 'admin', 'mod', 'member' ),
			) ) );
		} else {
			$query = new BP_User_Query( $query_args );
		}
		
		$members = array();
		
		foreach( $query->results as $member ) {
			$mentionname = bp_activity_get_user_mentionname( $member->ID );
			
			$default_conversations = bp_get_user_meta( bp_loggedin_user_id(), 'bp_ajax_messages_default_conversations', true );
			
			if( isset( $default_conversations[ $member->ID ] ) ) {
				$link = bp_get_message_thread_view_link( $default_conversations[ $member->ID ] );
			} else {
				$link = apply_filters( 'bp_get_send_private_message_link', add_query_arg( array(
					'r' => bp_core_get_username( $member->ID ),
					'_wpnonce' => wp_create_nonce(),
				), bp_loggedin_user_domain() . bp_get_messages_slug() . '/compose/' ) );
			}
			
			$members[] = array(
				'display_name'  => $member->display_name,
				'user_domain'   => bp_core_get_user_domain( $member->ID ),
				'mentionname'   => $mentionname,
				'last_activity' => $member->last_activity,
				'last_active'   => bp_core_time_since( $member->last_activity ),
				'timestamp'     => strtotime( $member->last_activity ),
				'link'          => $link,
				'avatar'        => bp_core_fetch_avatar( array(
					'item_id' => $member->ID,
					'type'    => 'thumb',
					'width'   => 48,
					'height'  => 48,
					'email'   => $member->user_email,
				) ),
			);
		}
		
		if( ! empty( $data['bp_ajax_messages_get_members_list']['search_terms'] ) ) {
			if( isset( $data['bp_ajax_messages_get_members_list']['from_compose'] ) && $data['bp_ajax_messages_get_members_list']['from_compose'] ) {
				$response['bp_ajax_messages_member_suggestions'] = array(
					'members'       => $members,
					'max_num_pages' => 1,
					'from_search'   => true,
					'search_terms'  => $data['bp_ajax_messages_get_members_list']['search_terms'],
				);
			} elseif( isset( $data['bp_ajax_messages_get_members_list']['friends'] ) && $data['bp_ajax_messages_get_members_list']['friends'] ) {
				$response['bp_ajax_messages_friends_list'] = array(
					'members'       => $members,
					'max_num_pages' => 1,
					'from_search'   => true,
					'search_terms'  => $data['bp_ajax_messages_get_members_list']['search_terms'],
				);
			} elseif( isset( $data['bp_ajax_messages_get_members_list']['group'] ) && $data['bp_ajax_messages_get_members_list']['group'] ) {
				$response['bp_ajax_messages_group_members_list'] = array(
					'group'         => $data['bp_ajax_messages_get_members_list']['group'],
					'members'       => $members,
					'max_num_pages' => 1,
					'from_search'   => true,
					'search_terms'  => $data['bp_ajax_messages_get_members_list']['search_terms'],
				);
			} else {
				$response['bp_ajax_messages_members_list'] = array(
					'members'       => $members,
					'max_num_pages' => 1,
					'from_search'   => true,
					'search_terms'  => $data['bp_ajax_messages_get_members_list']['search_terms'],
				);
			}
		} else {
			if( isset( $data['bp_ajax_messages_get_members_list']['friends'] ) && $data['bp_ajax_messages_get_members_list']['friends'] ) {
				$response['bp_ajax_messages_friends_list'] = array(
					'members'       => $members,
					'max_num_pages' => ceil( (int) $query->total_users / (int) $query->query_vars['per_page'] ),
				);
			} elseif( isset( $data['bp_ajax_messages_get_members_list']['group'] ) && $data['bp_ajax_messages_get_members_list']['group'] ) {
				$response['bp_ajax_messages_group_members_list'] = array(
					'group'         => $data['bp_ajax_messages_get_members_list']['group'],
					'members'       => $members,
					'max_num_pages' => ceil( (int) $query->total_users / (int) $query->query_vars['per_page'] ),
				);
			} else {
				$response['bp_ajax_messages_members_list'] = array(
					'members'       => $members,
					'max_num_pages' => ceil( (int) $query->total_users / (int) $query->query_vars['per_page'] ),
				);
			}
		}
		
		return $response;
	}
	
	public static function get_groups_list( $response = array(), $data = array() ) {
		if( ! isset( $data['bp_ajax_messages_get_groups_list'] ) ) {
			return $response;
		}
		
		$query_args = array(
			'type'            => 'active',
			'orderby'         => 'last_activity',
			'per_page'        => $data['bp_ajax_messages_get_groups_list']['limit'],
			'page'            => $data['bp_ajax_messages_get_groups_list']['page'],
			'user_id'         => bp_loggedin_user_id(),
			'populate_extras' => false,
		);
		
		if( ! empty( $data['bp_ajax_messages_get_groups_list']['search_terms'] ) ) {
			$query_args['search_terms'] = $data['bp_ajax_messages_get_groups_list']['search_terms'];
		}
		
		$query = BP_Groups_Group::get( $query_args );
		
		$groups = array();
		
		foreach( $query['groups'] as $group ) {
			$groups[] = array(
				'name'          => apply_filters( 'bp_get_group_name', $group->name ),
				'slug'          =>$group->slug,
				'members_link'  => trailingslashit( bp_get_group_permalink( $group ) . 'members' ),
				'member_count'  => $group->total_member_count - 1,
				'avatar'        => bp_core_fetch_avatar( array(
					'item_id'    => $group->id,
					'title'      => $group->name,
					'avatar_dir' => 'group-avatars',
					'object'     => 'group',
					'type'       => 'thumb',
					'alt'        => sprintf( __( 'Group logo of %s', 'bpajaxchat' ), $group->name ),
					'width'      => 48,
					'height'     => 48,
				) ),
			);
		}
		
		$response['bp_ajax_messages_groups_list'] = array(
			'groups'        => $groups,
			'max_num_pages' => ceil( (int) $query->total / (int) $data['bp_ajax_messages_get_groups_list']['limit'] ),
		);
		
		if( ! empty( $data['bp_ajax_messages_get_groups_list']['search_terms'] ) ) {
			$response['bp_ajax_messages_groups_list']['from_search']   = true;
			$response['bp_ajax_messages_groups_list']['max_num_pages'] = 1;
			$response['bp_ajax_messages_groups_list']['search_terms']  = $data['bp_ajax_messages_get_groups_list']['search_terms'];
		}
			
		return $response;
	}
	
	public static function filter_message_thread_subject( $subject ) {
		if( false === strpos( $subject, '<!-- BP AJAX Messages Autogen Subject' ) ) {
			return $subject;
		}
		
		global $messages_template;
		if( ! isset( $messages_template ) ) {
			return __( 'No Subject', 'bpajaxchat' );
		}
		
		$recipients = BP_Messages_Thread::get_recipients_for_thread();
		$user_id    = bp_loggedin_user_id();
		
		if( isset( $recipients[ $user_id ] ) ) {
			unset( $recipients[ $user_id ] );
		}
		
		$display_names = array();
		
		foreach( $recipients as $recipient ) {
			$display_names[] = esc_html( bp_core_get_user_displayname( $recipient->user_id ) );
		}
		
		$subject = sprintf( $subject, join( ', ', $display_names ) );
		
		return $subject;
	}
	
}

function bp_ajax_messages() {
	if( ! class_exists( 'BuddyPress' ) ) {
		return;
	}
	
	return new BP_AJAX_Messages();
}

if( defined( 'BUDDYPRESS_LATE_LOAD' ) ) {
	add_action( 'plugins_loaded', 'bp_ajax_messages', (int) BUDDYPRESS_LATE_LOAD + 1 );
} else {
	add_action( 'plugins_loaded', 'bp_ajax_messages' );
}