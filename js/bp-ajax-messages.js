(function($) {
	if( typeof window.wp == 'undefined' || typeof window.wp.heartbeat == 'undefined' ) {
		return false;
	}
	
	var args        = bp_ajax_messages_args,
		scrollLock  = false,
		lastScrollY = 0,
		$document   = $(document),
		$body       = $('body');

	function build_messenger() {
		var $messenger = $('<div class="ajax-messenger" id="ajax-messenger"></div>'),
			$toggle    = $('<a href="#" class="ajax-messenger-toggle" draggable="false"></a>'),
			$content   = $('<div class="ajax-messenger-content"></div>'),
			$caret     = $('<span class="ajax-messenger-caret"></span>'),
			$compose   = $('<a href="#ajax-messenger-compose-panel" class="ajax-messenger-action ajax-messenger-compose"></a>'),
			$close     = $('<a href="#" class="ajax-messenger-action ajax-messenger-close"></a>'),
			$tabs      = $('<nav class="ajax-messenger-tabs"></nav>'),
			$panels    = $('<div class="ajax-messenger-panels"></div>');
		
		$toggle.append(args.messenger_icon);
		
		$toggle.on('click', toggle_messenger);
		
		$messenger.append($toggle);
		
		$content.append($caret);
		
		var $compose_label      = $('<span class="ajax-messenger-action-label"></span>'),
			$compose_panel      = $('<div class="ajax-messenger-panel compose" id="ajax-messenger-compose-panel"></div>'),
			$compose_header     = $('<div class="ajax-messenger-panel-header"></div>'),
			$compose_content    = $('<ul class="ajax-messenger-panel-content"></ul>'),
			$compose_send_to    = $('<li class="ajax-messenger-send-to"></li>'),
			$compose_input      = $('<input type="text" name="ajax_messenger_send_to_input" autocomplete="off" />'),
			$compose_recipients = $('<input type="hidden" name="ajax_messenger_send_to_usernames" class="" id="ajax-messenger-send-to-usernames" />'),
			$compose_results    = $('<li class="ajax-messenger-search-results"></li>'),
			$compose_conv_name  = $('<li class="ajax-messenger-compose-subject"></li>'),
			$compose_subject    = $('<input type="text" name="ajax_messenger_subject" autocomplete="off" />'),
			$compose_form       = $('<form class="ajax-messenger-panel-compose"></form>'),
			$compose_message    = $('<textarea></textarea>');
		
		$compose_header.html('Compose');
		
		$compose_input.attr('placeholder', args.send_to_placeholder);
		
		$compose_send_to.append($compose_input);
		$compose_send_to.append(args.loading_icon);
		$compose_send_to.append($compose_recipients);
		
		$compose_content.append($compose_send_to);
		
		var timeout;
		
		$compose_input.data('cache', {});
		
		$compose_input.on('input', function(event) {
			var $input = $(this),
				terms  = $input.val();
			
			$compose_results.children().remove();
			
			if( terms != '') {
				$input.addClass('searching');
				$compose_results.addClass('visible');
				
				clearTimeout(timeout);
				
				timeout = setTimeout(function() {
					var cache = $input.data('cache');
					
					if( terms in cache ) {
						$input.removeClass('searching');
						
						build_suggestions_list(cache[terms]);
					} else {
						messenger_panel_content_search(terms, $compose_panel);
					}
				}, 400);
			} else {
				$input.removeClass('searching');
				$compose_results.removeClass('visible');
				
				clearTimeout(timeout);
			}
		});
		
		$compose_content.append($compose_results);
		
		$compose_subject.attr('placeholder', args.subject_placeholder);
		
		$compose_conv_name.append($compose_subject);
		
		$compose_content.append($compose_conv_name);
		
		$compose_content.on('mouseenter', function() {
			if( this.scrollHeight > this.clientHeight ) {
				scrollLock = true;
			}
		});
		
		$compose_content.on('mouseleave', function() {
			scrollLock = false;
		});
		
		$compose_content.on('mousewheel', function(event) {
			if( this.scrollHeight > this.clientHeight && this.scrollTop === 0 && event.originalEvent.deltaY < 0 ) {
				event.preventDefault();
			}
		});
		
		$compose_message.attr('placeholder', args.reply_placeholder);
		
		$compose_message.on('change cut paste drop keydown input', resize_textarea);
		
		$compose_message.on('keydown', function(event) {
			if(event.keyCode === 13 && !event.altKey && !event.ctrlKey && !event.shiftKey) {
				event.preventDefault();
				
				var $this          = $(this),
					$content       = $this.parent().parent().children('.ajax-messenger-panel-content'),
					$send_to       = $content.children('.ajax-messenger-send-to'),
					$send_to_input = $send_to.children('input[type="text"]'),
					$conv_name     = $content.children('.ajax-messenger-compose-subject'),
					$subject       = $conv_name.children('input'),
					subject        = $subject.val().toString(),
					content        = $this.val(),
					usernames      = $content.children('.ajax-messenger-send-to').children('#ajax-messenger-send-to-usernames').attr('class').split(' '),
					emojis         = {':neutral:':'1f610',':twisted:':'1f608',':arrow:':'27a1',':shock:':'1f62f',':smile:':'1f642',':???:':'1f615',':cool:':'1f60e',':evil:':'1f47f',':grin:':'1f600',':idea:':'1f4a1',':oops:':'1f633',':razz:':'1f61b',':roll:':'1f644',':wink:':'1f609',':cry:':'1f625',':eek:':'1f62e',':lol:':'1f606',':mad:':'1f621',':sad:':'1f641','8-)':'1f60e','8-O':'1f62f',':-(':'1f641',':-)':'1f642',':-?':'1f615',':-D':'1f600',':-P':'1f61b',':-o':'1f62e',':-x':'1f621',':-|':'1f610',';-)':'1f609','8O':'1f62f',':(':'1f641',':)':'1f642',':?':'1f615',':D':'1f600',':P':'1f61b',':o':'1f62e',':x':'1f621',':|':'1f610',';)':'1f609',':!:':'2757',':?:':'2753'};
				
				var preview, emoji, replace, regex, matches;
				
				if( content.trim() == '' ) {
					return;
				}
				
				if( usernames.length === 1 && usernames[0] == '' ) {
					$send_to.addClass('highlighted');
					$send_to_input.focus();
					return;
				}
				
				if( usernames.length > 1 && subject == '' ) {
					$conv_name.addClass('highlighted');
					$subject.focus();
					return;
				}
				
				var thread_id = usernames.join('-'),
					$threads  = $('#ajax-messages'),
					$thread   = $threads.children('#ajax-thread-' + thread_id);
				
				if( ! $thread.length ) {
					var recipients = [];
					
					$.each(usernames, function(key, username) {
						recipients.push({
							username     : username,
							display_name : $send_to.children('#un-' + username).find('.display-name').text(),
							permalink    : $send_to.children('#un-' + username).find('#link-' + username).attr('href'),
						});
					});
					
					var $recipient = $send_to.children('.ajax-messenger-send-to-friend').first();
					
					var $thread = build_thread({
						thread_id  : thread_id,
						avatar     : $recipient.find('img.avatar').clone(),
						subject    : subject,
						recipients : recipients,
					});
					
					$thread.addClass('collapsing');
					$threads.prepend($thread);
					
					setTimeout(function() {
						$thread.removeClass('collapsing');
					}, 0);
					
					setTimeout(function() {
						var $wrap = $thread.children('.ajax-thread');
						
						if( $thread.hasClass('open') ) {
							$wrap.focus();
							$wrap.children('.ajax-thread-reply').children('textarea').focus();
						} else {
							$thread.children('.ajax-thread-toggle').trigger('click');
						}
					}, 0);
				} else {
					if( subject != '' ) {
						$thread.children('.ajax-thread').children('.ajax-thread-header').children('.ajax-thread-subject').text(subject);
					}
					
					var $wrap = $thread.children('.ajax-thread');
					
					if( $thread.hasClass('open') ) {
						$wrap.focus();
						$wrap.children('.ajax-thread-reply').children('textarea').focus();
					} else {
						$thread.children('.ajax-thread-toggle').trigger('click');
					}
				}
				
				var $count = $content.parent().parent().parent().children('.ajax-messenger-compose').children('.ajax-messenger-compose-count');
				
				$count.removeClass('alert').addClass('no-alert').text('');
				$this.val('').removeAttr('style');
				$conv_name.removeClass('highlighted').removeClass('visible');
				$subject.val('');
				$send_to.removeClass('highlighted');
				$send_to.children('.ajax-messenger-send-to-friend').remove();
				$send_to.children('input[type="text"]').val('');
				$send_to.children('#ajax-messenger-send-to-usernames').attr('class', '');
				
				if( content in emojis ) {
					preview = '<img draggable="false" class="emoji" alt="&#x' + emojis[content] + ';" src="' + args.emoji_url + emojis[content] + args.emoji_ext + '" />';
					
					$message.addClass('ajax-emoji-message');
				} else {
					if( typeof wp.emoji != 'undefined' ) {
						emoji = wp.emoji.parse(content);
						
						var $emoji = $.parseHTML(emoji);
						
						if( $emoji.length == 1 && $emoji[0].className == 'emoji' ) {
							preview = emoji;
							
							$message.addClass('ajax-emoji-message');
						} else {
							preview = content;
							replace = {};
							
							$.each(emojis, function(smiley, emoji) {
								smiley  = smiley.replace(/(?=[\/\\^$*+?.()|{}[\]])/g, "\\");
								regex   = new RegExp("(?:^|\\s)(" + smiley + ")(?:(\\s|$))");
								matches = preview.match(regex);
								
								if( matches ) {
									match = matches[1];
									
									replace[match] = '<img draggable="false" class="emoji" alt="&#x' + emoji + ';" src="' + args.emoji_url + emoji + args.emoji_ext + '" />';
								}
							});
							
							preview = ('<p>%s</p>').replace('%s', $('<div></div>').text(preview.replace(/(<([^>]+)>)/ig,"")).html().replace(/(?:\r\n\r\n|\r\r|\n\n)/g, '</p><p>').replace(/(?:\r\n|\r|\n)/g, '<br />'));
							
							$.each(replace, function(smiley, emoji) {
								preview = preview.replace(smiley, emoji);
							});
						}
					} else {
						preview = ('<p>%s</p>').replace('%s', $('<div></div>').text(content.replace(/(<([^>]+)>)/ig,"")).html().replace(/(?:\r\n\r\n|\r\r|\n\n)/g, '</p><p>').replace(/(?:\r\n|\r|\n)/g, '<br />'));
					}
				}
				
				var $messages  = $thread.children('.ajax-thread').children('.ajax-thread-messages'),
					$message   = $('<li class="ajax-thread-message sent-by-me loading"></li>');
				
				$message.html(preview);
				
				$messages.append($message);
				
				if( $messages.prop('clientHeight') < $messages.prop('scrollHeight') ) {
					$messages.scrollTo( $messages.prop('scrollHeight') );
					
					if( $messages.parent().find('.ajax-thread-messages:hover').length ) {
						$body.addClass('ajax-thread-hover');
					}
				}
				
				var queue = wp.heartbeat.getQueuedItem('bp_ajax_messages_send_reply') || {
					cookie   : bp_get_cookies(),
					_wpnonce : args.nonce,
					messages : [],
				};
				
				queue.messages.push({
					recipients : recipients,
					subject    : subject,
					content    : content,
				});
				
				wp.heartbeat.enqueue('bp_ajax_messages_send_reply', queue);
				
				if( queue.messages.length == 1 ) {
					wp.heartbeat.connectNow();
				} else {
					wp.heartbeat.interval(5);
				}
			}
		});
		
		$compose_form.append($compose_message);
		
		$compose_panel.append($compose_header);
		$compose_panel.append($compose_content);
		$compose_panel.append($compose_form);
		
		$panels.append($compose_panel);
		
		$compose_label.text(args.compose_label);
		
		$compose.append(args.compose_icon);
		$compose.append($compose_label);
		
		$compose.on('click', function(event) {
			event.preventDefault();
			
			var $this = $(this);
			
			if( $this.hasClass('active') ) {
				return true;
			}
			
			var $parent = $this.parent(),
				$panels = $parent.children('.ajax-messenger-panels'),
				$panel  = $panels.children('.ajax-messenger-panel.compose');
			
			$parent.children('.ajax-messenger-tabs').children('.ajax-messenger-tab.active').removeClass('active');
			
			$this.addClass('active');
			
			$panels.children('.ajax-messenger-panel.active').removeClass('active').addClass('deactivating');
			$panel.addClass('activating');
			
			setTimeout(function() {
				$panels.children('.ajax-messenger-panel.deactivating').removeClass('deactivating');
				$panel.removeClass('activating').addClass('active');
			}, 250);
			
			setTimeout(function() {
				$panel.children('.ajax-messenger-panel-content').children('.ajax-messenger-send-to').children('input').focus();
			}, 250);
		});
		
		$content.append($compose);
		
		$close.html(args.close_icon);
		
		$close.on('click', function(event) {
			event.preventDefault();
			
			$messenger.removeClass('open');
		});
		
		$content.append($close);
		
		var $recent_tab   = $('<a href="#ajax-messenger-inbox-panel" class="ajax-messenger-tab inbox active"></a>'),
			$recent_icon  = $('<span class="ajax-messenger-tab-icon"></span>'),
			$recent_label = $('<span class="ajax-messenger-tab-label"></span>');
		
		$recent_icon.html('<i class="fa fa-clock-o"></i>');
		$recent_label.html('Recent');
		
		$recent_tab.append($recent_icon);
		$recent_tab.append($recent_label);
		
		$recent_tab.on('click', function(event) {
			event.preventDefault();
			
			var $this = $(this);
			
			if( $this.hasClass('active') ) {
				return true;
			}
			
			var $parent = $this.parent(),
				$granpa = $parent.parent(),
				$panels = $granpa.children('.ajax-messenger-panels'),
				$panel  = $panels.children('.ajax-messenger-panel.inbox');
			
			$parent.children('.ajax-messenger-tab.active').removeClass('active');
			$parent.parent().children('.ajax-messenger-compose.active').removeClass('active');
			
			$this.addClass('active');
			
			$panels.children('.ajax-messenger-panel.active').removeClass('active').addClass('deactivating');
			$panel.addClass('activating');
			
			setTimeout(function() {
				$panels.children('.ajax-messenger-panel.deactivating').removeClass('deactivating');
				$panel.removeClass('activating').addClass('active');
			}, 250);
		});
		
		$tabs.append($recent_tab);
		
		var $starred_tab   = $('<a href="#ajax-messenger-starred-panel" class="ajax-messenger-tab starred"></a>'),
			$starred_icon  = $('<span class="ajax-messenger-tab-icon"></span>'),
			$starred_label = $('<span class="ajax-messenger-tab-label"></span>');
		
		$starred_icon.html('<i class="fa fa-star"></i>');
		$starred_label.html('Starred');
		
		$starred_tab.append($starred_icon);
		$starred_tab.append($starred_label);
		
		$starred_tab.on('click', function(event) {
			event.preventDefault();
			
			var $this = $(this);
			
			if( $this.hasClass('active') ) {
				return true;
			}
			
			var $parent = $this.parent(),
				$granpa = $parent.parent(),
				$panels = $granpa.children('.ajax-messenger-panels'),
				$panel  = $panels.children('.ajax-messenger-panel.starred');
			
			$parent.children('.ajax-messenger-tab.active').removeClass('active');
			$parent.parent().children('.ajax-messenger-compose.active').removeClass('active');
			
			$this.addClass('active');
			
			$panels.children('.ajax-messenger-panel.active').removeClass('active').addClass('deactivating');
			$panel.addClass('activating');
			
			setTimeout(function() {
				$panels.children('.ajax-messenger-panel.deactivating').removeClass('deactivating');
				$panel.removeClass('activating').addClass('active');
			}, 250);
			
			
			if( $panel.children('.ajax-messenger-panel-content').children('.ajax-messenger-loading-content').length ) {
				wp.heartbeat.enqueue('bp_ajax_messages_get_message_threads', {
					box   : 'starred',
					limit : 10,
					page  : 1,
				});
				
				wp.heartbeat.connectNow();
			}
		});
		
		$tabs.append($starred_tab);
		
		var $friends_tab   = $('<a href="#ajax-messenger-friends-panel" class="ajax-messenger-tab friends"></a>'),
			$friends_icon  = $('<span class="ajax-messenger-tab-icon"></span>'),
			$friends_label = $('<span class="ajax-messenger-tab-label"></span>');
		
		$friends_icon.html('<i class="fa fa-users"></i>');
		$friends_label.html('Friends');
		
		$friends_tab.append($friends_icon);
		$friends_tab.append($friends_label);
		
		$friends_tab.on('click', function(event) {
			event.preventDefault();
			
			var $this = $(this);
			
			if( $this.hasClass('active') ) {
				return true;
			}
			
			var $parent = $this.parent(),
				$granpa = $parent.parent(),
				$panels = $granpa.children('.ajax-messenger-panels'),
				$panel  = $panels.children('.ajax-messenger-panel.friends');
			
			$parent.children('.ajax-messenger-tab.active').removeClass('active');
			$parent.parent().children('.ajax-messenger-compose.active').removeClass('active');
			
			$this.addClass('active');
			
			$panels.children('.ajax-messenger-panel.active').removeClass('active').addClass('deactivating');
			$panel.addClass('activating');
			
			setTimeout(function() {
				$panels.children('.ajax-messenger-panel.deactivating').removeClass('deactivating');
				$panel.removeClass('activating').addClass('active');
			}, 250);
			
			
			if( $panel.children('.ajax-messenger-panel-content').children('.ajax-messenger-loading-content').length ) {
				wp.heartbeat.enqueue('bp_ajax_messages_get_members_list', {
					friends : true,
					limit   : 10,
					page    : 1,
				});
				
				wp.heartbeat.connectNow();
			}
		});
		
		$tabs.append($friends_tab);
		
		var $members_tab   = $('<a href="#ajax-messenger-members-panel" class="ajax-messenger-tab members"></a>'),
			$members_icon  = $('<span class="ajax-messenger-tab-icon"></span>'),
			$members_label = $('<span class="ajax-messenger-tab-label"></span>');
		
		$members_icon.html('<i class="fa fa-list-ul"></i>');
		$members_label.html('Members');
		
		$members_tab.append($members_icon);
		$members_tab.append($members_label);
		
		$members_tab.on('click', function(event) {
			event.preventDefault();
			
			var $this = $(this);
			
			if( $this.hasClass('active') ) {
				return true;
			}
			
			var $parent = $this.parent(),
				$granpa = $parent.parent(),
				$panels = $granpa.children('.ajax-messenger-panels'),
				$panel  = $panels.children('.ajax-messenger-panel.members');
			
			$parent.children('.ajax-messenger-tab.active').removeClass('active');
			$parent.parent().children('.ajax-messenger-compose.active').removeClass('active');
			
			$this.addClass('active');
			
			$panels.children('.ajax-messenger-panel.active').removeClass('active').addClass('deactivating');
			$panel.addClass('activating');
			
			setTimeout(function() {
				$panels.children('.ajax-messenger-panel.deactivating').removeClass('deactivating');
				$panel.removeClass('activating').addClass('active');
			}, 250);
			
			
			if( $panel.children('.ajax-messenger-panel-content').children('.ajax-messenger-loading-content').length ) {
				wp.heartbeat.enqueue('bp_ajax_messages_get_members_list', {
					limit   : 10,
					page    : 1,
				});
				
				wp.heartbeat.connectNow();
			}
		});
		
		$tabs.append($members_tab);
		
		var $groups_tab   = $('<a href="#ajax-messenger-groups-panel" class="ajax-messenger-tab groups"></a>'),
			$groups_icon  = $('<span class="ajax-messenger-tab-icon"></span>'),
			$groups_label = $('<span class="ajax-messenger-tab-label"></span>');
		
		$groups_icon.html('<i class="fa fa-bullhorn"></i>');
		$groups_label.html('Groups');
		
		$groups_tab.append($groups_icon);
		$groups_tab.append($groups_label);
		
		$groups_tab.on('click', function(event) {
			event.preventDefault();
			
			var $this = $(this);
			
			if( $this.hasClass('active') ) {
				return true;
			}
			
			var $parent = $this.parent(),
				$granpa = $parent.parent(),
				$panels = $granpa.children('.ajax-messenger-panels'),
				$panel  = $panels.children('.ajax-messenger-panel.groups');
			
			$parent.children('.ajax-messenger-tab.active').removeClass('active');
			$parent.parent().children('.ajax-messenger-compose.active').removeClass('active');
			
			$this.addClass('active');
			
			$panels.children('.ajax-messenger-panel.active').removeClass('active').addClass('deactivating');
			$panel.addClass('activating');
			
			setTimeout(function() {
				$panels.children('.ajax-messenger-panel.deactivating').removeClass('deactivating');
				$panel.removeClass('activating').addClass('active');
			}, 250);
			
			
			if( $panel.children('.ajax-messenger-panel-content').children('.ajax-messenger-loading-content').length ) {
				wp.heartbeat.enqueue('bp_ajax_messages_get_groups_list', {
					limit   : 10,
					page    : 1,
				});
				
				wp.heartbeat.connectNow();
			}
		});
		
		$tabs.append($groups_tab);
		
		$content.append($tabs);
		
		$recent_panel = messenger_panel({
			name         : 'inbox',
			active       : true,
			title        : 'Recent',
			box          : 'inbox',
			loading_text : args.loading_recent,
			search_text  : args.search_threads,
		});
		
		$starred_panel = messenger_panel({
			name         : 'starred',
			active       : false,
			title        : 'Starred',
			loading_text : args.loading_starred,
			search_text  : args.search_threads,
		});
		
		$friends_panel = messenger_panel({
			name         : 'friends',
			active       : false,
			title        : 'Friends',
			loading_text : args.loading_friends,
			search_text  : args.search_friends,
		});
		
		$members_panel = messenger_panel({
			name         : 'members',
			active       : false,
			title        : 'Members',
			loading_text : args.loading_members,
			loading_more : args.loading_more_members,
			search_text  : args.search_members,
		});
		
		$groups_panel = messenger_panel({
			name         : 'groups',
			active       : false,
			title        : 'Groups',
			loading_text : args.loading_groups,
			search_text  : args.search_groups,
		});
		
		$panels.append($recent_panel);
		$panels.append($starred_panel);
		$panels.append($friends_panel);
		$panels.append($members_panel);
		$panels.append($groups_panel);
		
		$content.append($panels);
		
		$messenger.append($content);
		
		return $messenger;
	}
	
	function messenger_panel( options ) {
		if( ! options ) {
			return false;
		}
		
		var $panel   = $('<div class="ajax-messenger-panel ' + options.name + '" id="ajax-messenger-' + options.name + '-panel"></div>'),
			$header  = $('<div class="ajax-messenger-panel-header"></div>'),
			$content = $('<ul class="ajax-messenger-panel-content"></ul>'),
			$loader  = $('<li class="ajax-messenger-loading-content"></li>'),
			$footer  = $('<form class="ajax-messenger-panel-search"></form>'),
			$results = $('<ul class="ajax-messenger-search-results"></ul>'),
			$search  = $('<input type="search" name="ajax_messenger_search_' + options.name + '_threads" />');
		
		if( options.active ) {
			$panel.addClass('active');
		}
		
		$header.html(options.title);
		
		$panel.addClass('loading-content');
		
		$loader.text(options.loading_text);
		$loader.prepend(args.loading_icon);
		
		$content.append($loader);
		
		if( options.box ) {
			wp.heartbeat.enqueue('bp_ajax_messages_get_message_threads', {
				box   : options.box,
				limit : 10,
				page  : 1,
			});
		}
		
		$content.on('mouseenter', function() {
			if( this.scrollHeight > this.clientHeight ) {
				scrollLock = true;
			}
		});
		
		$content.on('mouseleave', function() {
			scrollLock = false;
		});
		
		$content.on('mousewheel', function(event) {
			if( this.scrollHeight > this.clientHeight && this.scrollTop === 0 && event.originalEvent.deltaY < 0 ) {
				event.preventDefault();
			}
		});
		
		$results.on('mouseenter', function() {
			if( this.scrollHeight > this.clientHeight ) {
				scrollLock = true;
			}
		});
		
		$results.on('mouseleave', function() {
			scrollLock = false;
			$body.removeClass('ajax-messenger-panel-content-hover');
		});
		
		$results.on('mousewheel', function(event) {
			if( this.scrollHeight > this.clientHeight && this.scrollTop === 0 && event.originalEvent.deltaY < 0 ) {
				event.preventDefault();
			}
		});
		
		$search.attr('placeholder', options.search_text);
		
		$footer.append($search);
		$footer.append(args.loading_icon);
		$footer.append($results);
		
		var timeout;
		
		$search.data('cache', {});
		
		$search.on('input', function(event) {
			var $input = $(this),
				terms  = $input.val();
			
			$results.children().remove();
			
			if( terms != '') {
				$input.addClass('searching');
				$results.addClass('visible');
				
				clearTimeout(timeout);
				
				timeout = setTimeout(function() {
					var cache = $input.data('cache');
					
					if( terms in cache ) {
						$input.removeClass('searching');
						
						if( options.name == 'inbox' || options.name == 'starred' ) {
							build_threads_list(cache[terms], options.name, 1, true);
						} else if( options.name == 'groups' ) {
							build_groups_list(cache[terms], 1, true);
						} else {
							build_members_list(cache[terms], 1, true, options.name);
						}
					} else {
						messenger_panel_content_search(terms, $panel);
					}
				}, 400);
			} else {
				$input.removeClass('searching');
				$results.removeClass('visible');
				
				clearTimeout(timeout);
			}
		});
		
		$panel.append($header);
		$panel.append($content);
		$panel.append($footer);
		
		return $panel;
	}
	
	function messenger_panel_content_search(terms, $panel) {
		var panel_name = $panel.attr('id').substr( 15, $panel.attr('id').length ),
			action, query_args;
		
		if( panel_name.indexOf('group-') !== 0 ) {
			panel_name = panel_name.slice( 0, panel_name.length - 6 );
		}
		
		action     = panel_name + '_list',
		query_args = {
			limit        : Number( args.search_limit ),
			page         : 1,
			search_terms : terms,
		};
		
		if( panel_name == 'compose' ) {
			query_args.from_compose = true;
			action                  = 'members_list';
		} if( panel_name == 'inbox' || panel_name == 'starred' ) {
			query_args.box = panel_name;
			action         = 'message_threads';
		} else if( panel_name == 'friends' ) {
			query_args.friends = true;
			action = 'members_list';
		} else if( panel_name.indexOf('group-') === 0 ) {
			query_args.group = panel_name.substr( 6, panel_name.length );
			action = 'members_list';
		}
		
		wp.heartbeat.enqueue('bp_ajax_messages_get_' + action, query_args);
		
		wp.heartbeat.connectNow();
	}
	
	function messenger_panel_content_scroll(event) {
		if(this.scrollTop > this.scrollHeight - this.clientHeight - 40) {
			var $this      = $(this),
				$panel    = $this.parent(),
				$loader    = $('<li class="ajax-messenger-loading-content"></li>'),
				panel_name = $panel.attr('id').substr( 15, $panel.attr('id').length ),
				lastpage   = Number( $this.data('pages') ),
				action, query_args;
			
			$this.off('scroll', messenger_panel_content_scroll);
			
			if( panel_name.indexOf('group-') !== 0 ) {
				panel_name = panel_name.slice( 0, panel_name.length - 6 );
			}
			
			$loader.text(args['loading_more_' + panel_name]);
			$loader.prepend(args.loading_icon);
			
			$this.append($loader);
			
			action     = panel_name + '_list',
			query_args = {
				limit   : 10,
				page    : lastpage + 1,
			};
			
			if( panel_name == 'inbox' || panel_name == 'starred' ) {
				query_args.box = panel_name;
				action         = 'message_threads';
			} else if( panel_name == 'friends' ) {
				query_args.friends = true;
				action = 'members_list';
			} else if( panel_name.indexOf('group-') === 0 ) {
				query_args.group = panel_name.substr( 6, panel_name.length );
				action = 'members_list';
			}
			
			wp.heartbeat.enqueue('bp_ajax_messages_get_' + action, query_args);
			
			wp.heartbeat.connectNow();
		}
	}
	
	function build_suggestions_list(members) {
		var $messenger = $('#ajax-messenger').children('.ajax-messenger-content'),
			$compose   = $messenger.children('.ajax-messenger-compose'),
			$count     = $compose.children('.ajax-messenger-compose-count'),
			$panel     = $messenger.children('.ajax-messenger-panels').children('.compose'),
			$content   = $panel.children('.ajax-messenger-panel-content'),
			$results   = $content.children('.ajax-messenger-search-results'),
			$input     = $content.children('.ajax-messenger-send-to').children('input[type="text"]'),
			$send_to   = $content.children('.ajax-messenger-send-to').children('#ajax-messenger-send-to-usernames');
		
		if( ! $count.length ) {
			$count     = $('<span class="ajax-messenger-compose-count">0</span>');
			
			$count.data('recipients', []);
			
			$compose.append($count);
		}
		
		$input.removeClass('searching');
		
		$.each(members, function(index, member) {
			if( $send_to.hasClass(member.mentionname) ) {
				return true;
			}
			
			var $member       = $('<li class="ajax-messenger-member" id="ajax-messenger-member-' + member.mentionname + '"></li>'),
				$display_name = $('<a class="display-name"></a>'),
				$username     = $('<span class="username"></span>');
			
			$member.append(member.avatar);
			
			$display_name.attr('href', member.link);
			$display_name.text(member.display_name);
			
			$display_name.on('click', function(event) {
				event.preventDefault();
				
				var $this      = $(this),
					count      = Number( $count.text() ),
					username   = member.mentionname,
					recipients = $count.data('recipients');
				
				$input.val('').focus();
				$results.removeClass('visible');
				$results.children().remove();
				
				if( -1 === $.inArray(username, recipients) ) {
					var $clone  = $this.parent().clone(),
						$remove = $('<a href="#" class="remove-member"></a>');
					
					$remove.on('click', function(event) {
						event.preventDefault();
						
						var $this      = $(this),
							$parent    = $this.parent(),
							username   = $parent.attr('id').substr( 22, $parent.attr('id').length ),
							count      = Number( $count.text() ),
							recipients = $count.data('recipients');
						
						$send_to.removeClass(username);
						
						count--;
						
						if( count <= 1 ) {
							$content.children('.ajax-messenger-compose-subject').removeClass('visible');
						}
						
						for( var key in recipients ) {
							if( recipients[key] == username ) {
								recipients.splice(key, 1);
							}
						}
						
						$count.data('recipients', recipients);
						$count.text(count);
						
						if( 0 === count ) {
							$count.removeClass('alert').addClass('no-alert');
						}
						
						$parent.parent().children('input[type="text"]').focus();
						
						$parent.remove();
						
						var $panels  = $messenger.children('.ajax-messenger-panels'),
							$friends = $panels.children('.friends'),
							$members = $panels.children('.members'),
							$groups  = $panels.children('.groups').children('.ajax-messenger-panel-content').children('.ajax-messenger-group');
						
						$friends.children('.ajax-messenger-panel-content').children('#ajax-messenger-member-' + username).removeClass('selected');
						$friends.children('.ajax-messenger-panel-search').children('.ajax-messenger-search-results').children('#ajax-messenger-member-' + username).removeClass('selected');
						
						$members.children('.ajax-messenger-panel-content').children('#ajax-messenger-member-' + username).removeClass('selected');
						$members.children('.ajax-messenger-panel-search').children('.ajax-messenger-search-results').children('#ajax-messenger-member-' + username).removeClass('selected');
						
						$groups.each(function() {
							var $group = $(this);
							
							$group.children('.ajax-messenger-group-members').children('#ajax-messenger-member-' + username).removeClass('selected');
							$group.children('.ajax-messenger-group-members-search').children('.ajax-messenger-search-results').children('#ajax-messenger-member-' + username).removeClass('selected');
						});
					});
					
					$clone.append($remove);
					
					$input.before($clone);
					
					$send_to.addClass(username);
					
					count++;
					
					if( count > 1 ) {
						$content.children('.ajax-messenger-compose-subject').addClass('visible');
					}
					
					recipients.push(username);
					
					$count.data('recipients', recipients);
					
					$count.removeClass('no-alert').addClass('alert');
					
					$count.text(count);
					
					var $panels  = $messenger.children('.ajax-messenger-panels'),
						$friends = $panels.children('.friends'),
						$members = $panels.children('.members'),
						$groups  = $panels.children('.groups').children('.ajax-messenger-panel-content').children('.ajax-messenger-group');
					
					$friends.children('.ajax-messenger-panel-content').children('#ajax-messenger-member-' + username).addClass('selected');
					$friends.children('.ajax-messenger-panel-search').children('.ajax-messenger-search-results').children('#ajax-messenger-member-' + username).addClass('selected');
					
					$members.children('.ajax-messenger-panel-content').children('#ajax-messenger-member-' + username).addClass('selected');
					$members.children('.ajax-messenger-panel-search').children('.ajax-messenger-search-results').children('#ajax-messenger-member-' + username).addClass('selected');
					
					$groups.each(function() {
						var $group = $(this);
						
						$group.children('.ajax-messenger-group-members').children('#ajax-messenger-member-' + username).addClass('selected');
						$group.children('.ajax-messenger-group-members-search').children('.ajax-messenger-search-results').children('#ajax-messenger-member-' + username).addClass('selected');
					});
				}
			});
			
			$member.append($display_name);
			
			$username.text(member.mentionname);
			$member.append($username);
			
			$results.append($member);
		});
		
		var is_hover = $panel.find('.ajax-messenger-search-results:hover').length;
		
		if( is_hover && $results.prop('scrollHeight') > $results.prop('clientHeight') ) {
			scrollLock = true;
		}
	}
	
	function build_threads_list(threads, box, max_num_pages, from_search) {
		var $messenger = $('#ajax-messenger'),
			$panel     = $messenger.children('.ajax-messenger-content').children('.ajax-messenger-panels').children('.' + box),
			$content   = $panel.children('.ajax-messenger-panel-content'),
			$results   = $panel.children('.ajax-messenger-panel-search').children('.ajax-messenger-search-results'),
			$loader    = $content.children('.ajax-messenger-loading-content');
		
		if( ! from_search ) {
			$panel.removeClass('loading-content');
			
			if( $loader.is(':first-child') ) {
				$content.data('pages', 0);
			}
			
			var lastpage = Number( $content.data('pages') ),
				newpage  = lastpage + 1;
			
			$content.data('pages', newpage);
			
			$loader.remove();
		} else {
			$results.parent().children('input[type="search"]').removeClass('searching');
		}
		
		$.each(threads, function(index, thread) {
			var $thread         = $('<li class="ajax-messenger-thread" id="ajax-messenger-thread-' + thread.thread_id + '"></li>'),
				$thread_header  = $('<div class="thread-header"></div>'),
				$subject        = $('<a class="thread-subject"></a>'),
				$chat_icon      = $('<span class="chat-icon"></span>'),
				$status_icon    = $('<span class="status-icon"></span>'),
				$message        = $('<span class="last-message-content"></span>'),
				$timestamp      = $('<a class="time-since"></a>');
			
			$thread.append(thread.last_sender_avatar);
			
			if( thread.last_message_subject == '' ) {
				$subject.attr('href', thread.last_sender_display_name);
				$subject.text(thread.last_sender_display_name);
			} else {
				$subject.attr('href', args.thread_base + thread.thread_id + '/');
				$subject.html(thread.last_message_subject);
			}
			
			if( thread.chat_icon ) {
				$chat_icon.html(thread.chat_icon);
				//$thread.append($chat_icon);
				$subject.prepend($chat_icon);
			}
			
			//$thread.append($subject);
			$thread_header.append($subject);
			
			$timestamp.attr('href', thread.permalink);
			$timestamp.data('timestamp', thread.last_message_timestamp);
			
			var date     = new Date(thread.last_message_timestamp * 1000),
				hours    = date.getHours(),
				minutes  = date.getMinutes(),
				meridian = ( hours >= 12 ? 'pm' : 'am' );
			
			hours = hours % 12;
			hours = ( hours ? hours : 12 );
			
			minutes = ( minutes < 10 ? '0' + minutes : minutes );
			
			$timestamp.text(hours + ':' + minutes + ' ' + meridian );
			
			$timestamp.on('click', function(event) {
				event.preventDefault();
				
				var $this     = $(this),
					$granpa   = $this.parent().parent(),
					thread_id = $this.attr('href').replace(args.thread_base, '').replace(/\D/g,''),
					$threads  = $('#ajax-messages'),
					$thread   = $threads.children('#ajax-thread-' + thread_id);
				
				$messenger.removeClass('open').addClass('no-transition');
				
				setTimeout(function() {
					$messenger.removeClass('no-transition');
				}, 250);
				
				if( ! $thread.length ) {
					var subject = thread.last_message_subject == '' ? thread.last_sender_display_name : thread.last_message_subject;
					
					$thread = build_thread({
						thread_id  : thread_id,
						avatar     : $granpa.children('img.avatar').clone(),
						subject    : subject,
						recipients : thread.recipients,
					});
					
					$thread.addClass('collapsing');
					$threads.prepend($thread);
					
					setTimeout(function() {
						$thread.removeClass('collapsing');
					}, 0);
					
					setTimeout(function() {
						var $wrap = $thread.children('.ajax-thread');
						
						if( $thread.hasClass('open') ) {
							$wrap.focus();
							$wrap.children('.ajax-thread-reply').children('textarea').focus();
						} else {
							$thread.children('.ajax-thread-toggle').trigger('click');
						}
					}, 0);
				} else {
					var $wrap = $thread.children('.ajax-thread');
					
					if( $thread.hasClass('open') ) {
						$wrap.focus();
						$wrap.children('.ajax-thread-reply').children('textarea').focus();
					} else {
						$thread.children('.ajax-thread-toggle').trigger('click');
					}
				}
			});
			
			//$thread.append($timestamp);
			$thread_header.append($timestamp);
			
			$thread.append($thread_header);
			
			$message.html(thread.last_message_content);
			
			if( thread.status_icon ) {
				$status_icon.html(thread.status_icon);
				$message.prepend($status_icon);
				//$thread_content.append($status_icon);
			}
			
			$thread.append($message);
			//$thread_content.append($message);
			
			$thread.append($message);
			
			if( ! from_search ) {
				$content.append($thread);
			} else {
				$results.append($thread);
			}
		});
		
		if( ! from_search ) {
			var is_hover = $panel.find('.ajax-messenger-panel-content:hover').length;
			
			if( is_hover && $content.prop('scrollHeight') > $content.prop('clientHeight') ) {
				scrollLock = true;
			}
			
			if( newpage < max_num_pages ) {
				$content.on('scroll', messenger_panel_content_scroll);
			}
		} else {
			var is_hover = $panel.find('.ajax-messenger-search-results:hover').length;
			
			if( is_hover && $results.prop('scrollHeight') > $results.prop('clientHeight') ) {
				scrollLock = true;
			}
		}
	}
	
	function build_members_list(members, max_num_pages, from_search, panel, group) {
		var $messenger = $messenger = $('#ajax-messenger'),
			$panel     = $messenger.children('.ajax-messenger-content').children('.ajax-messenger-panels').children('.' + panel),
			$content   = $panel.children('.ajax-messenger-panel-content'),
			$results   = $panel.children('.ajax-messenger-panel-search').children('.ajax-messenger-search-results'),
			$loader    = $content.children('.ajax-messenger-loading-content'),
			$send_to   = $messenger.children('.ajax-messenger-content').children('.ajax-messenger-panels').children('.compose').children('.ajax-messenger-panel-content').children('.ajax-messenger-send-to').children('#ajax-messenger-send-to-usernames');
		
		if( group ) {
			var $group   = $('#ajax-messenger-group-' + group),
				$content = $group.children('.ajax-messenger-group-members'),
				$results = $group.children('.ajax-messenger-group-members-search').children('.ajax-messenger-search-results'),
				$loader  = $content.children('.ajax-messenger-group-loading-members');
		}
		
		if( ! from_search ) {
			if( ! group ) {
				$panel.removeClass('loading-content');
			} else {
				$group.removeClass('loading-members');
			}
			
			if( $loader.is(':first-child') ) {
				$content.data('pages', 0);
			}
			
			var lastpage = Number( $content.data('pages') ),
				newpage  = lastpage + 1;
			
			$content.data('pages', newpage);
			
			$loader.remove();
		} else {
			$results.parent().children('input[type="search"]').removeClass('searching');
		}
		
		$.each(members, function(index, member) {
			var $member         = $('<li class="ajax-messenger-member" id="ajax-messenger-member-' + member.mentionname + '"></li>'),
				$display_name   = $('<a class="display-name"></a>'),
				$timestamp      = $('<a class="time-since"></a>'),
				$username       = $('<span class="username"></span>'),
				$checkbox       = $('<span class="ajax-messenger-checkbox"></span>'),
				$checked_icon   = $('<i class="fa fa-check-square-o"></i>'),
				$unchecked_icon = $('<i class="fa fa-square-o"></i>');
			
			$member.append(member.avatar);
			
			$display_name.attr('href', member.user_domain);
			$display_name.text(member.display_name);
			$member.append($display_name);
			
			$timestamp.attr('href', member.link);
			$timestamp.data('timestamp', member.timestamp);
			$timestamp.text( args.last_active.replace( '%s', member.last_active ) );
			
			$timestamp.on('click', function(event) {
				event.preventDefault();
				
				var $this    = $(this),
					$parent  = $this.parent(),
					$threads = $('#ajax-messages');
				
				if( $this.attr('href').indexOf(args.thread_base) === 0 ) {
					var thread_id = $this.attr('href').replace(args.thread_base, '').replace(/\D/g,'');
				} else {
					var thread_id = $parent.attr('id').substr( 22, $parent.attr('id').length );
				}
				
				var $thread = $threads.children('#ajax-thread-' + thread_id);
				
				$messenger.removeClass('open').addClass('no-transition');
				
				setTimeout(function() {
					$messenger.removeClass('no-transition');
				}, 250);
				
				if( ! $thread.length ) {
					$thread = build_thread({
						thread_id  : thread_id,
						avatar     : $this.parent().children('img.avatar').clone(),
						recipients : [
							{
								username     : $parent.attr('id').substr( 22, $parent.attr('id').length ),
								display_name : $this.parent().children('.display-name').text(),
								permalink    : $this.parent().children('.display-name').attr('href'),
							}
						],
					});
					
					$thread.addClass('collapsing');
					$threads.prepend($thread);
					
					setTimeout(function() {
						$thread.removeClass('collapsing');
					}, 0);
					
					setTimeout(function() {
						var $wrap = $thread.children('.ajax-thread');
						
						if( $thread.hasClass('open') ) {
							$wrap.focus();
							$wrap.children('.ajax-thread-reply').children('textarea').focus();
						} else {
							$thread.children('.ajax-thread-toggle').trigger('click');
						}
					}, 0);
				} else {
					var $wrap = $thread.children('.ajax-thread');
					
					if( $thread.hasClass('open') ) {
						$wrap.focus();
						$wrap.children('.ajax-thread-reply').children('textarea').focus();
					} else {
						$thread.children('.ajax-thread-toggle').trigger('click');
					}
				}
			});
			
			$member.append($timestamp);
			
			$username.text(member.mentionname);
			$member.append($username);
			
			$checkbox.append($checked_icon);
			$checkbox.append($unchecked_icon);
			
			$checkbox.on('click', function(event) {
				event.preventDefault();
				
				var $this      = $(this),
					$member    = $this.parent(),
					$compose   = $messenger.children('.ajax-messenger-content').children('.ajax-messenger-compose'),
					$count     = $compose.children('.ajax-messenger-compose-count'),
					username   = $member.attr('id').substr( 22, $member.attr('id').length ),
					count      = Number( $count.text() ),
					recipients = $count.data('recipients');
				
				if( $member.hasClass('selected') ) {
					var $compose_content = $messenger.children('.ajax-messenger-content').children('.ajax-messenger-panels').children('.compose').children('.ajax-messenger-panel-content'),
						$compose_send_to = $compose_content.children('.ajax-messenger-send-to');
					
					$member.removeClass('selected');
					
					count--;
					
					if( count <= 1 ) {
						$compose_content.children('.ajax-messenger-compose-subject').removeClass('visible');
					}
					
					for( var key in recipients ) {
						if( recipients[key] == username ) {
							recipients.splice(key, 1);
						}
					}
					
					$count.data('recipients', recipients);
					$count.text(count);
					
					if( 0 === count ) {
						$count.removeClass('alert').addClass('no-alert');
					}
					
					$compose_send_to.children('#ajax-messenger-member-' + username).remove();
					$compose_send_to.children('#ajax-messenger-send-to-usernames').removeClass(username);
					
					var $panels  = $messenger.children('.ajax-messenger-content').children('.ajax-messenger-panels'),
						$friends = $panels.children('.friends'),
						$members = $panels.children('.members'),
						$groups  = $panels.children('.groups').children('.ajax-messenger-panel-content').children('.ajax-messenger-group');
					
					$friends.children('.ajax-messenger-panel-content').children('#ajax-messenger-member-' + username).removeClass('selected');
					$friends.children('.ajax-messenger-panel-search').children('.ajax-messenger-search-results').children('#ajax-messenger-member-' + username).removeClass('selected');
					
					$members.children('.ajax-messenger-panel-content').children('#ajax-messenger-member-' + username).removeClass('selected');
					$members.children('.ajax-messenger-panel-search').children('.ajax-messenger-search-results').children('#ajax-messenger-member-' + username).removeClass('selected');
					
					$groups.each(function() {
						var $group = $(this);
						
						$group.children('.ajax-messenger-group-members').children('#ajax-messenger-member-' + username).removeClass('selected');
						$group.children('.ajax-messenger-group-members-search').children('.ajax-messenger-search-results').children('#ajax-messenger-member-' + username).removeClass('selected');
					});
				} else {
					$member.addClass('selected');
					
					if( ! $count.length ) {
						$count = $('<span class="ajax-messenger-compose-count" data-recipients=""></span>');
						count          = 0;
						recipients     = '';
						
						$compose.append($count);
					}
					
					if( -1 === $.inArray(username, recipients) ) {
						var $compose_content = $messenger.children('.ajax-messenger-content').children('.ajax-messenger-panels').children('.compose').children('.ajax-messenger-panel-content'),
							$compose_send_to = $compose_content.children('.ajax-messenger-send-to');
						
						count++;
						
						if( count > 1 ) {
							$compose_content.children('.ajax-messenger-compose-subject').addClass('visible');
						}
						
						$count.data('recipients', recipients);
						$count.removeClass('no-alert').addClass('alert');
						$count.text(count);
						
						var $clone  = $member.clone(),
							$remove = $('<a href="#" class="remove-member"></a>');
						
						$clone.removeClass('selected');
						$clone.children('.time-since').remove();
						$clone.children('.ajax-messenger-checkbox').remove();
						
						$remove.on('click', function(event) {
							var $this      = $(this),
								$parent    = $this.parent(),
								username   = $parent.attr('id').substr( 22, $parent.attr('id').length ),
								count      = Number( $count.text() ),
								recipients = $count.data('recipients');
							
							$send_to.removeClass(username);
							
							count--;
							
							if( count <= 1 ) {
								$content.children('.ajax-messenger-compose-subject').removeClass('visible');
							}
							
							for( var key in recipients ) {
								if( recipients[key] == username ) {
									recipients.splice(key, 1);
								}
							}
							
							$count.data('recipients', recipients);
							$count.text(count);
							
							if( 0 === count ) {
								$count.removeClass('alert').addClass('no-alert');
							}
							
							$parent.parent().children('input[type="text"]').focus();
							
							$parent.remove();
							
							var $panels  = $messenger.children('.ajax-messenger-content').children('.ajax-messenger-panels'),
								$friends = $panels.children('.friends'),
								$members = $panels.children('.members'),
								$groups  = $panels.children('.groups').children('.ajax-messenger-panel-content').children('.ajax-messenger-group');
							
							$friends.children('.ajax-messenger-panel-content').children('#ajax-messenger-member-' + username).removeClass('selected');
							$friends.children('.ajax-messenger-panel-search').children('.ajax-messenger-search-results').children('#ajax-messenger-member-' + username).removeClass('selected');
							
							$members.children('.ajax-messenger-panel-content').children('#ajax-messenger-member-' + username).removeClass('selected');
							$members.children('.ajax-messenger-panel-search').children('.ajax-messenger-search-results').children('#ajax-messenger-member-' + username).removeClass('selected');
							
							$groups.each(function() {
								var $group = $(this);
								
								$group.children('.ajax-messenger-group-members').children('#ajax-messenger-member-' + username).removeClass('selected');
								$group.children('.ajax-messenger-group-members-search').children('.ajax-messenger-search-results').children('#ajax-messenger-member-' + username).removeClass('selected');
							});
						});
						
						$clone.append($remove);
						
						$compose_send_to.children('input[type="text"]').before($clone);
						
						$compose_send_to.children('#ajax-messenger-send-to-usernames').addClass(username);
						
						var $panels  = $messenger.children('.ajax-messenger-content').children('.ajax-messenger-panels'),
							$friends = $panels.children('.friends'),
							$members = $panels.children('.members'),
							$groups  = $panels.children('.groups').children('.ajax-messenger-panel-content').children('.ajax-messenger-group');
						
						$friends.children('.ajax-messenger-panel-content').children('#ajax-messenger-member-' + username).addClass('selected');
						$friends.children('.ajax-messenger-panel-search').children('.ajax-messenger-search-results').children('#ajax-messenger-member-' + username).addClass('selected');
						
						$members.children('.ajax-messenger-panel-content').children('#ajax-messenger-member-' + username).addClass('selected');
						$members.children('.ajax-messenger-panel-search').children('.ajax-messenger-search-results').children('#ajax-messenger-member-' + username).addClass('selected');
						
						$groups.each(function() {
							var $group = $(this);
							
							$group.children('.ajax-messenger-group-members').children('#ajax-messenger-member-' + username).addClass('selected');
							$group.children('.ajax-messenger-group-members-search').children('.ajax-messenger-search-results').children('#ajax-messenger-member-' + username).addClass('selected');
						});
					}
				}
			});
			
			$member.append($checkbox);
			
			if( $send_to.hasClass(member.mentionname) ) {
				$member.addClass('selected');
			}
			
			if( ! from_search ) {
				$content.append($member);
			} else {
				$results.append($member);
			}
		});
		
		var content_class = '.ajax-messenger-panel-content:hover',
			results_class = '.ajax-messenger-search-results:hover';
		
		if( group ) {
			content_class = ('.ajax-messenger-group-members:hover');
			results_class = ('.ajax-messenger-group-members-search .ajax-messenger-search-results:hover');
		}
		
		var is_hover;
		
		if( ! from_search ) {
			if( ! group ) {
				is_hover = $panel.find('.ajax-messenger-panel-content:hover').length;
			} else {
				is_hover = $group.find('.ajax-messenger-group-members:hover').length;
			}
			
			if( is_hover && $content.prop('scrollHeight') > $content.prop('clientHeight') ) {
				scrollLock = true;
			}
			
			if( newpage < max_num_pages ) {
				$content.on('scroll', messenger_panel_content_scroll);
			}
		} else {
			if( ! group ) {
				is_hover = $panel.find('.ajax-messenger-search-results:hover').length;
			} else {
				is_hover = $group.children('.ajax-messenger-group-members-search').find('.ajax-messenger-search-results:hover').length;
			}
			
			if( is_hover && $results.prop('scrollHeight') > $results.prop('clientHeight') ) {
				scrollLock = true;
			}
		}
	}
	
	function build_groups_list(groups, max_num_pages, from_search) {
		var $messenger = $messenger = $('#ajax-messenger'),
			$panel     = $messenger.children('.ajax-messenger-content').children('.ajax-messenger-panels').children('.groups'),
			$header    = $panel.children('.ajax-messenger-panel-header'),
			$back_btn  = $('<a href="#" class="back-to-groups"></a>'),
			$content   = $panel.children('.ajax-messenger-panel-content'),
			$results   = $panel.children('.ajax-messenger-panel-search').children('.ajax-messenger-search-results'),
			$loader    = $content.children('.ajax-messenger-loading-content');
		
		if( ! from_search ) {
			$panel.removeClass('loading-content');
			
			if( $loader.is(':first-child') ) {
				$content.data('pages', 0);
			}
			
			var lastpage = Number( $content.data('pages') ),
				newpage  = lastpage + 1;
			
			$content.data('pages', newpage);
			
			$loader.remove();
		} else {
			$results.parent().children('input[type="search"]').removeClass('searching');
		}
		
		$.each(groups, function(index, group) {
			var $group         = $('<li class="ajax-messenger-group loading-members" id="ajax-messenger-group-' + group.slug + '"></li>'),
				$display_name  = $('<a class="display-name"></a>'),
				$member_count  = $('<a class="member-count"></a>'),
				$group_members = $('<ul class="ajax-messenger-group-members"></ul>'),
				$loader        = $('<li class="ajax-messenger-group-loading-members"></li>'),
				$form          = $('<form class="ajax-messenger-group-members-search"></form>'),
				$search        = $('<input type="search" name="ajax_messenger_search_group_' + group.slug + '_members" />'),
				$s_results     = $('<ul class="ajax-messenger-search-results"></ul>');
			
			$group.append(group.avatar);
			
			$display_name.attr('href', group.members_link);
			$display_name.text(group.name);
			$group.append($display_name);
			
			$member_count.attr('href', group.members_link);
			
			if( 1 == group.member_count ) {
				$member_count.text( args.member_count_singular.replace( '%s', group.member_count ) );
			} else {
				$member_count.text( args.member_count_plural.replace( '%s', group.member_count ) );
			}
			
			$member_count.on('click', function(event) {
				event.preventDefault();
				
				var $this    = $(this),
					$group   = $this.parent(),
					$members = $group.children('.ajax-messenger-group-members'),
					$search  = $group.children('.ajax-messenger-group-members-search'),
					$panel   = $group.parent().parent(),
					$header  = $panel.children('.ajax-messenger-panel-header'),
					$content = $panel.children('.ajax-messenger-panel-content');
				
				$members.css('top', $content.scrollTop());
				$search.css('top', $content.scrollTop() + $content.outerHeight());
				$s_results.css('top', -$content.outerHeight() -1);
				
				$group.addClass('opening');
				$panel.addClass('group-opening');
				
				setTimeout(function() {
					$group.removeClass('opening').addClass('open');
					$panel.removeClass('group-opening').addClass('group-open');
				}, 250);
				
				if( $members.children('.ajax-messenger-group-loading-members').length ) {
					wp.heartbeat.enqueue('bp_ajax_messages_get_members_list', {
						group : $group.attr('id').substr( 21, $group.attr('id').length ),
						limit : 10,
						page  : 1,
					});
					
					wp.heartbeat.connectNow();
				}
			});
			
			$group.append($member_count);
			
			$loader.text(args.loading_members);
			$loader.prepend(args.loading_icon);
			
			$search.attr('placeholder', args.search_members);
			
			$s_results.on('mouseenter', function() {
				if( this.scrollHeight > this.clientHeight ) {
					scrollLock = true;
				}
			});
			
			$s_results.on('mouseleave', function() {
				scrollLock = false;
			});
			
			$s_results.on('mousewheel', function(event) {
				if( this.scrollHeight > this.clientHeight && this.scrollTop === 0 && event.originalEvent.deltaY < 0 ) {
					event.preventDefault();
				}
			});
			
			$form.append($search);
			$form.append(args.loading_icon);
			$form.append($s_results);
			
			var timeout;
			
			$search.data('cache', {});
			
			$search.on('input', function(event) {
				var $input = $(this),
					terms  = $input.val();
				
				$s_results.children().remove();
				
				if( terms != '') {
					$input.addClass('searching');
					$s_results.addClass('visible');
					
					clearTimeout(timeout);
					
					timeout = setTimeout(function() {
						var cache = $input.data('cache');
						
						if( terms in cache ) {
							$input.removeClass('searching');
							
							build_members_list(cache[terms], 1, true, 'groups', group.slug);
						} else {
							messenger_panel_content_search(terms, $group);
						}
					}, 400);
				} else {
					$input.removeClass('searching');
					$s_results.removeClass('visible');
					
					clearTimeout(timeout);
				}
			});
			
			$group_members.append($form);
			$group_members.append($loader);
			
			$group_members.on('mouseenter', function() {
				if( this.scrollHeight > this.clientHeight ) {
					scrollLock = true;
				}
			});
			
			$group_members.on('mouseleave', function() {
				scrollLock = false;
			});
			
			$group_members.on('mousewheel', function(event) {
				if( this.scrollHeight > this.clientHeight && this.scrollTop === 0 && event.originalEvent.deltaY < 0 ) {
					event.preventDefault();
				}
			});
			
			$group.append($group_members);
			$group.append($form);
			
			if( ! from_search ) {
				$content.append($group);
			} else {
				$results.append($group);
			}
		});
		
		if( ! from_search ) {
			var is_hover = $panel.find('.ajax-messenger-panel-content:hover').length;
			
			if( is_hover && $content.prop('scrollHeight') > $content.prop('clientHeight') ) {
				scrollLock = true;
			}
			
			if( newpage < max_num_pages ) {
				$content.on('scroll', messenger_panel_content_scroll);
			}
		} else {
			var is_hover = $panel.find('.ajax-messenger-search-results:hover').length;
			
			if( is_hover && $results.prop('scrollHeight') > $results.prop('clientHeight') ) {
				scrollLock = true;
			}
		}
		
		$back_btn.text(args.back_btn_label);
		$back_btn.prepend(args.back_btn_icon);
		
		$back_btn.on('click', function(event) {
			event.preventDefault();
			
			var $group   = $content.children('.ajax-messenger-group.open'),
				$members = $group.children('.ajax-messenger-group-members'),
				$search  = $group.children('.ajax-messenger-group-members-search');
			
			$group.removeClass('open').addClass('closing');
			$panel.removeClass('group-open').addClass('group-closing');
			
			setTimeout(function() {
				$group.removeClass('closing');
				$panel.removeClass('group-closing');
				
				$members.removeAttr('style');
				$search.removeAttr('style');
			}, 250);
		})
		
		$header.append($back_btn);
	}
	
	function toggle_messenger(event) {
		event.preventDefault();
		
		var $this      = $(this),
			$messenger = $this.parent(),
			$chat      = $messenger.parent(),
			$threads   = $('#ajax-messages').children('.ajax-thread-container'),
			$content   = $messenger.children('.ajax-messenger-content'),
			$caret     = $content.children('.ajax-messenger-caret'),
			$recent    = $content.children('.ajax-messenger-panels').children('.inbox');
		
		if( $messenger.hasClass('open') ) {
			$messenger.removeClass('open');
		} else {
			$threads.removeClass('open').addClass('no-transition');
				
			setTimeout(function() {
				$threads.removeClass('no-transition');
			}, 250);
			
			if( $recent.hasClass('loading-content') ) {
				wp.heartbeat.connectNow();
			}
			
			$content.removeAttr('style');
			
			var wrapOffset = $content.offset().top - 24 + $content.outerHeight(),
				chatOffset = $chat.offset().top + $chat.outerHeight() - 5;
			
			if( wrapOffset > chatOffset ) {
				$content.css('top', -(wrapOffset - chatOffset));
				$caret.css('top', wrapOffset - chatOffset + 16);
			}
			
			$messenger.addClass('open');
		}
	}
	
	function build_thread( thread ) {
		var $thread     = $('<div class="ajax-thread-container" id="ajax-thread-' + thread.thread_id + '"></div>'),
			$toggle     = $('<a href="#" class="ajax-thread-toggle"></a>'),
			$wrap       = $('<div class="ajax-thread"></div>'),
			$caret      = $('<span class="ajax-thread-caret"></span>'),
			$header     = $('<header class="ajax-thread-header"></header>'),
			$permalink  = $('<a class="ajax-thread-subject"></a>'),
			$recipients = $('<span class="ajax-thread-recipients"></span>'),
			$close      = $('<a href="#" class="ajax-thread-action ajax-thread-close"></a>'),
			$settings   = $('<div class="ajax-thread-action ajax-thread-settings"></div>'),
			$messages   = $('<ul class="ajax-thread-messages"></ul>'),
			$reply      = $('<form class="ajax-thread-reply"></form>'),
			$textarea   = $('<textarea></textarea>');
		
		if( ! $.isNumeric( thread.thread_id ) && typeof thread.recipients != 'undefined' ) {
			$thread.attr('data-recipients', thread.recipients.map(function(recipient) {
				return recipient.username;
			}).join(','));
		}
		
		$toggle.append(thread.avatar);
		
		if( typeof thread.unread_count != 'undefined' && Number( thread.unread_count ) > 0 ) {
			var $count = $('<span class="unread-count"></span>');
			
			$count.text( thread.unread_count );
			
			$toggle.append($count);
		}
		
		$toggle.on('click', toggle_thread);
		
		if( typeof thread.subject != 'undefined' && thread.subject != '' ) {
			if( $.isNumeric( thread.thread_id ) ) {
				$permalink.attr('href', args.thread_base + thread.thread_id + '/');
			} else {
				$permalink.attr('href', '#');
				
				$permalink.on('click', function(event) {
					event.preventDefault();
				});
			}
			
			$permalink.html( thread.subject );
		} else if( typeof thread.recipients != 'undefined' && Object.keys(thread.recipients).length <= 2 ) {
			$.each(thread.recipients, function(key, recipient) {
				if( typeof recipient.user_id != 'undefined' && recipient.user_id == args.user_id ) {
					return true;
				}
				
				$permalink.attr('href', recipient.permalink);
				$permalink.html( recipient.display_name );
			});
		}
		
		if( typeof thread.recipients != 'undefined' && Object.keys(thread.recipients).length > 2 ) {
			var display_names = [];
			
			$.each(thread.recipients, function(key, recipient) {
				if( typeof recipient.user_id != 'undefined' && recipient.user_id == args.user_id ) {
					return true;
				}
				
				display_names.push( recipient.display_name );
			});
			
			$recipients.text(display_names.join(', '));
			
			$permalink.append($recipients);
		}
		
		$header.append($permalink);
		
		$close.html(args.close_icon);
		
		$close.on('click', function(event) {
			event.preventDefault();
			
			$thread.removeClass('open');
		});
		
		var $settings_toggle = $('<a href="#" class="ajax-settings-toggle"></a>'),
			$settings_menu   = $('<ul class="ajax-settings-menu" tabindex="0"></ul>'),
			$full_thread     = $('<li class="ajax-full-thread"><a href="' + args.thread_base + thread.thread_id + '/">See Full Conversation</a></li>'),
			$close_thread    = $('<li class="ajax-close-thread"><a href="#">Close Conversation</a></li>');
		
		$settings_toggle.html(args.settings_icon);
		
		$settings_toggle.on('click', function(event) {
			event.preventDefault();
			
			$(this).parent().toggleClass('open');
			
			$settings_menu.trigger('focus');
		});
		
		$settings_menu.on('focusout', function(event) {
			if( $(event.relatedTarget).parent().parent().get(0) == this || $(event.relatedTarget).next().get(0) == this ) {
				event.stopPropagation();
			} else {
				$(this).parent().removeClass('open');
			}
		});
		
		$settings_menu.on('click', 'a', function(event) {
			event.preventDefault();
			
			$(this).parent().parent().parent().removeClass('open');
		});
		
		$full_thread.on('click', function(event) {
			window.location.href = event.target.href;
		});
		
		$close_thread.on('click', function(event) {
			$thread.removeClass('open');
			$thread.addClass('collapsing');
			setTimeout(function() {
				$thread.removeClass('collapsing');
				$thread.addClass('offscreen');
			}, 250);
		});
		
		if( $.isNumeric( thread.thread_id ) ) {
			$settings_menu.append($full_thread);
		}
		
		$settings_menu.append($close_thread);
		
		$settings.append($settings_toggle);
		$settings.append($settings_menu);
		
		$header.append($close);
		$header.append($settings);
		
		$messages.on('mouseenter', function() {
			if( this.scrollHeight > this.clientHeight ) {
				scrollLock = true;
			}
		});
		
		$messages.on('mouseleave', function() {
			if( this.scrollHeight > this.clientHeight ) {
				scrollLock = false;
			}
		});
		
		$messages.on('mousewheel', function(event) {
			if( this.scrollHeight > this.clientHeight && this.scrollTop === 0 && event.originalEvent.deltaY < 0 ) {
				event.preventDefault();
			}
		});
		
		$textarea.attr('placeholder', args.reply_placeholder);
		
		$textarea.on('focus', function(event) {
			if( $thread.hasClass( 'has-unread' ) ) {
				var thread_id = $thread.attr('id').substr( 12, $thread.attr('id').length );
				
				$thread.removeClass( 'has-unread' );
				
				$thread.children('.ajax-thread-toggle').children('.unread-count').remove();
				
				/*var queueObject = wp.heartbeat.getQueuedItem('bp_ajax_thread_markread'),
					thread_ids  = queueObject ? queueObject.thread_ids : [];
				
				if( thread_ids.indexOf( thread_id ) == -1 ) {
					thread_ids.push( thread_id );
				}
				
				wp.heartbeat.enqueue('bp_ajax_thread_markread', {
					thread_ids : thread_ids,
				});*/
				
				var thread_ids = wp.heartbeat.getQueuedItem('bp_ajax_thread_markread') || [];
				
				if( thread_ids.indexOf( thread_id ) == -1 ) {
					thread_ids.push( thread_id );
				}
				
				wp.heartbeat.enqueue('bp_ajax_thread_markread', thread_ids);
				
				$document.trigger('bp_ajax_thread_markread', [thread_id]);
			}
		});
		
		$textarea.on('change cut paste drop keydown input', resize_textarea);
		
		$textarea.on('keydown', send_reply);
		
		$reply.append($textarea);
		
		$wrap.append($caret);
		$wrap.append($header);
		$wrap.append($messages);
		$wrap.append($reply);
		
		$wrap.attr('tabindex', 0);
		
		$wrap.on('focus', function(event) {
			if( $thread.hasClass( 'has-unread' ) ) {
				var thread_id = $thread.attr('id').substr( 12, $thread.attr('id').length );
				
				$thread.removeClass( 'has-unread' );
				
				$thread.children('.ajax-thread-toggle').children('.unread-count').remove();
				
				/*var queueObject = wp.heartbeat.getQueuedItem('bp_ajax_thread_markread'),
					thread_ids  = queueObject ? queueObject.thread_ids : [];
				
				if( thread_ids.indexOf( thread_id ) == -1 ) {
					thread_ids.push( thread_id );
				}
				
				wp.heartbeat.enqueue('bp_ajax_thread_markread', {
					thread_ids : thread_ids,
				});*/
				
				var thread_ids = wp.heartbeat.getQueuedItem('bp_ajax_thread_markread') || [];
				
				if( thread_ids.indexOf( thread_id ) == -1 ) {
					thread_ids.push( thread_id );
				}
				
				wp.heartbeat.enqueue('bp_ajax_thread_markread', thread_ids);
				
				$document.trigger('bp_ajax_thread_markread', [thread_id]);
			}
		});
		
		$wrap.on('keydown', function(event) {
			if( event.keyCode !== 27 ) {
				return true;
			}
			
			$thread.removeClass('open');
			
			$wrap.blur();
			$textarea.blur();
		});
		
		$thread.append($toggle);
		$thread.append($wrap);
		
		if( typeof thread.messages == 'undefined' ) {
			if( $.isNumeric( thread.thread_id ) ) {
				var $loading  = $('<li class="ajax-loading-messages"></li>');
				
				$thread.addClass('loading-messages');
				
				$loading.text(args.loading_messages);
				$loading.prepend(args.loading_icon);
				
				$messages.append($loading);
				
				wp.heartbeat.enqueue('bp_ajax_messages_get_thread', {
					thread_id : thread.thread_id,
				});
				
				wp.heartbeat.connectNow();
				
				$document.trigger('bp_ajax_thread_markread', [thread.thread_id]);
			}
		} else {
			$.each(thread.messages, function(key, message) {
				var $message = $messages.children('#ajax-thread-message-' + message.id);
				
				if( $message.length ) {
					return true;
				}
				
				$message = $('<li class="ajax-thread-message" id="ajax-thread-message-' + message.id + '"></li>');
				
				if( message.type == 'emoji' ) {
					$message.addClass('ajax-emoji-message');
				}
				
				if( args.user_id == message.sender_id ) {
					$message.addClass('sent-by-me');
				}
				
				$message.html(message.message);
				
				$messages.append($message);
			});
			
			if( $messages.prop('clientHeight') < $messages.prop('scrollHeight') ) {
				$messages.scrollTo( $messages.prop('scrollHeight') );
				
				if( $messages.parent().find('.ajax-thread-messages:hover').length ) {
					$body.addClass('ajax-thread-hover');
				}
			}
			
			if( typeof thread.unread_count != 'undefined' && Number( thread.unread_count ) > 0 ) {
				if( $thread.children('.ajax-thread').is(':focus') || $textarea.is(':focus') ) {
					/*var queueObject = wp.heartbeat.getQueuedItem('bp_ajax_thread_markread'),
						thread_ids  = queueObject ? queueObject.thread_ids : [];
					
					if( thread_ids.indexOf( thread.thread_id ) == -1 ) {
						thread_ids.push( thread.thread_id );
					}
					
					wp.heartbeat.enqueue('bp_ajax_thread_markread', {
						thread_ids : thread_ids,
					});*/
					
					var thread_ids = wp.heartbeat.getQueuedItem('bp_ajax_thread_markread') || [];
					
					if( thread_ids.indexOf( thread.thread_id ) == -1 ) {
						thread_ids.push( thread.thread_id );
					}
					
					wp.heartbeat.enqueue('bp_ajax_thread_markread', thread_ids);
					
					$document.trigger('bp_ajax_thread_markread', [thread.thread_id]);
				} else {
					$thread.addClass('has-unread');
				}
			}
		}
		
		return $thread;
	}
	
	function toggle_thread(event) {
		event.preventDefault();
		
		var $this     = $(this),
			$threads  = $('#ajax-messages'),
			$thread   = $this.parent(),
			$messages = $thread.children('.ajax-thread').children('.ajax-thread-messages'),
			thread_id = $thread.attr('id').substr( 12, $thread.attr('id').length );
		
		if( $thread.hasClass('open') ) {
			$thread.removeClass('open');
		} else {
			var $chat      = $('#ajax-chat'),
				$messenger = $chat.children('#ajax-messenger'),
				$wrap      = $thread.children('.ajax-thread'),
				$caret     = $wrap.children('.ajax-thread-caret');
			
			$messenger.removeClass('open').addClass('no-transition');
			
			$threads.children('.ajax-thread-container').each(function() {
				var $this = $(this);
				
				if( $this.attr('id') != $thread.attr('id') ) {
					$this.removeClass('open').addClass('no-transition');
				}
			});
			
			setTimeout(function() {
				$messenger.removeClass('no-transition');
				
				$threads.children('.ajax-thread-container').removeClass('no-transition');
			}, 250);
			
			if( $thread.hasClass('collapsing') || $thread.hasClass('offscreen') ) {
				
				$threads.prepend($thread);
				
				if( $thread.hasClass('offscreen') ) {
					$thread.removeClass('offscreen');
					$thread.addClass('collapsing');
					
					setTimeout(function() {
						$thread.removeClass('collapsing');
					}, 0);
				} else {
					$thread.removeClass('collapsing');
				}
				
				setTimeout(function() {
					$wrap.removeAttr('style');
					
					var wrapOffset = $wrap.offset().top - 24 + $wrap.outerHeight(),
						chatOffset = $chat.offset().top + $chat.outerHeight() - 5;
					
					if( wrapOffset > chatOffset ) {
						$wrap.css('top', -(wrapOffset - chatOffset));
						$caret.css('top', wrapOffset - chatOffset + 16);
					}
					
					$thread.addClass('open');
					
					$wrap.focus();
					$wrap.children('.ajax-thread-reply').children('textarea').focus();
					
					if( $messages.prop('clientHeight') < $messages.prop('scrollHeight') ) {
						$messages.scrollTo( $messages.prop('scrollHeight') );
					}
				}, 0);
			} else {
				$wrap.removeAttr('style');
				
				var wrapOffset = $wrap.offset().top - 24 + $wrap.outerHeight(),
					chatOffset = $chat.offset().top + $chat.outerHeight() - 5;
				
				if( wrapOffset > chatOffset ) {
					$wrap.css('top', -(wrapOffset - chatOffset));
					$caret.css('top', wrapOffset - chatOffset + 16);
				}
				
				$thread.addClass('open');
				
				$wrap.focus();
				$wrap.children('.ajax-thread-reply').children('textarea').focus();
				
				if( $messages.prop('clientHeight') < $messages.prop('scrollHeight') ) {
					$messages.scrollTo( $messages.prop('scrollHeight') );
				}
			}
		}
	}
	
	function resize_textarea(event) {
		var $this = $(this),
			$messages = $this.closest('.ajax-thread').children('.ajax-thread-messages');
		
		if( this.clientHeight < this.scrollHeight ) {
			$this.css('height', this.scrollHeight);
			
			if( $messages.prop('clientHeight') < $messages.prop('scrollHeight') ) {
				$messages.scrollTo( $messages.prop('scrollHeight') );
				
				if( $messages.parent().find('.ajax-thread-messages:hover').length ) {
					$body.addClass('ajax-thread-hover');
				}
			}
		} else if( this.clientHeight >= this.scrollHeight ) {
			while( this.clientHeight >= this.scrollHeight ) {
				$this.css({
					height    : this.clientHeight - 20,
					marginTop : 20,
				});
			}
			
			$this.css({
				height    : this.scrollHeight,
				marginTop : 0,
			});
		}
	}
	
	function send_reply(event) {
		if(event.keyCode === 13 && !event.altKey && !event.ctrlKey && !event.shiftKey) {
			event.preventDefault();
			
			var $this      = $(this),
				$thread    = $this.parent().parent().parent(),//closest('.ajax-thread-container'),
				$messages  = $thread.children('.ajax-thread').children('.ajax-thread-messages'),
				$message   = $('<li class="ajax-thread-message sent-by-me loading"></li>'),
				content    = $this.val(),
				thread_id  = $thread.attr('id').substr( 12, $thread.attr('id').length ),
				emojis     = {':neutral:':'1f610',':twisted:':'1f608',':arrow:':'27a1',':shock:':'1f62f',':smile:':'1f642',':???:':'1f615',':cool:':'1f60e',':evil:':'1f47f',':grin:':'1f600',':idea:':'1f4a1',':oops:':'1f633',':razz:':'1f61b',':roll:':'1f644',':wink:':'1f609',':cry:':'1f625',':eek:':'1f62e',':lol:':'1f606',':mad:':'1f621',':sad:':'1f641','8-)':'1f60e','8-O':'1f62f',':-(':'1f641',':-)':'1f642',':-?':'1f615',':-D':'1f600',':-P':'1f61b',':-o':'1f62e',':-x':'1f621',':-|':'1f610',';-)':'1f609','8O':'1f62f',':(':'1f641',':)':'1f642',':?':'1f615',':D':'1f600',':P':'1f61b',':o':'1f62e',':x':'1f621',':|':'1f610',';)':'1f609',':!:':'2757',':?:':'2753'};
			
			var preview, emoji, replace, regex, matches;
			
			if( content.trim() == '' ) {
				return;
			}
			
			$this.val('').removeAttr('style').focus();
			
			if( content in emojis ) {
				preview = '<img draggable="false" class="emoji" alt="&#x' + emojis[content] + ';" src="' + args.emoji_url + emojis[content] + args.emoji_ext + '" />';
				
				$message.addClass('ajax-emoji-message');
			} else {
				if( typeof wp.emoji != 'undefined' ) {
					emoji = wp.emoji.parse(content);
					
					var $emoji = $.parseHTML(emoji);
					
					if( $emoji.length == 1 && $emoji[0].className == 'emoji' ) {
						preview = emoji;
						
						$message.addClass('ajax-emoji-message');
					} else {
						preview = content;
						replace = {};
						
						$.each(emojis, function(smiley, emoji) {
							smiley  = smiley.replace(/(?=[\/\\^$*+?.()|{}[\]])/g, "\\");
							regex   = new RegExp("(?:^|\\s)(" + smiley + ")(?:(\\s|$))");
							matches = preview.match(regex);
							
							if( matches ) {
								match = matches[1];
								
								replace[match] = '<img draggable="false" class="emoji" alt="&#x' + emoji + ';" src="' + args.emoji_url + emoji + args.emoji_ext + '" />';
							}
						});
						
						preview = ('<p>%s</p>').replace('%s', $('<div></div>').text(preview.replace(/(<([^>]+)>)/ig,"")).html().replace(/(?:\r\n\r\n|\r\r|\n\n)/g, '</p><p>').replace(/(?:\r\n|\r|\n)/g, '<br />'));
						
						$.each(replace, function(smiley, emoji) {
							preview = preview.replace(smiley, emoji);
						});
					}
				} else {
					preview = ('<p>%s</p>').replace('%s', $('<div></div>').text(content.replace(/(<([^>]+)>)/ig,"")).html().replace(/(?:\r\n\r\n|\r\r|\n\n)/g, '</p><p>').replace(/(?:\r\n|\r|\n)/g, '<br />'));
				}
			}
			
			$message.html(preview);
			
			$messages.append($message);
			
			if( $messages.prop('clientHeight') < $messages.prop('scrollHeight') ) {
				$messages.scrollTo( $messages.prop('scrollHeight') );
				
				if( $messages.parent().find('.ajax-thread-messages:hover').length ) {
					$body.addClass('ajax-thread-hover');
				}
			}
			
			var queue = wp.heartbeat.getQueuedItem('bp_ajax_messages_send_reply') || {
				cookie   : bp_get_cookies(),
				_wpnonce : args.nonce,
				messages : [],
			};
			
			if( $.isNumeric( thread_id ) ) {
				queue.messages.push({
					thread_id : thread_id,
					content   : content,
				});
			} else {
				queue.messages.push({
					recipients : $thread.data('recipients').split(','),
					content    : content,
				});
			}
			
			wp.heartbeat.enqueue('bp_ajax_messages_send_reply', queue);
			
			if( queue.messages.length == 1 ) {
				wp.heartbeat.connectNow();
			} else {
				wp.heartbeat.interval(5);
			}
		}
	}
	
	$document.ready(function() {
		var $chat      = $('#ajax-chat'),
			$threads   = $('#ajax-messages');
		
		window.addEventListener('scroll', function(event) {
			if(scrollLock) {
				window.scrollTo(0, lastScrollY);
			}
			
			lastScrollY = window.scrollY;
		});
		
		/*$(window).on('focus', function() {
			$body.removeClass('ajax-thread-hover');
			$body.removeClass('ajax-sortable-active');
			$body.removeClass('ajax-messenger-panel-content-hover');
		});*/
		
		if( ! $chat.length ) {
			$chat = $('<div class="ajax-chat" id="ajax-chat"></div>');
			$body.append($chat);
		}
		
		if( ! $threads.length ) {
			$threads = $('<div class="ajax-messages" id="ajax-messages"></div>');
			$chat.append($threads);
		}
		
		var $messenger = $threads.children('#ajax-messenger');
		
		if( ! $messenger.length ) {
			$messenger = build_messenger();
			$chat.append($messenger);
		}
		
		$messenger.droppable({
			accept: '.ajax-thread-container',
		}).sortable({
			connectWith : $threads,
			items       : '.ajax-thread-container',
			over        : function(event, ui) {
				var $placeholder  = $threads.children('.ajax-thread-placeholder'),
					$placeholder2 = $threads.children('.ajax-thread-placeholder2');
				
				$messenger.addClass('has-thread-over');
				$threads.addClass('has-thread-out');
				
				if( $placeholder.length ) {
					$messenger.append($placeholder);
				}
				
				$placeholder2.stop(true).css({
					height       : 58,
				});
			},
			out         : function(event, ui) {
				var $placeholder  = $(ui.placeholder),
					$placeholder2 = $threads.children('.ajax-thread-placeholder2');
				
				$messenger.removeClass('has-thread-over');
				$threads.removeClass('has-thread-out');
				
				$placeholder2.css({
					height       : 0,
				}).before($placeholder);
			},
			receive     : function(event, ui) {
				var $thread       = $(ui.item),
					$placeholder2 = $threads.children('.ajax-thread-placeholder2');
				
				if( $messenger.hasClass('has-thread-over') ) {
					$thread.removeClass('open');
					$thread.addClass('collapsing');
					
					setTimeout(function() {
						$placeholder2.stop(true, true).animate({
							height       : 0,
						}, 250, 'swing', function() {
							$(this).remove()
						});
					}, 250);
					
					setTimeout(function() {
						$threads.prepend($thread);
						
						$thread.removeClass('collapsing');
						$thread.addClass('offscreen');
					}, 500);
				} else {
					$placeholder2.before($thread);
					
					$placeholder2.stop(true, true).css({
						height       : 0,
					}).remove();
				}
			}
		});
		
		$threads.droppable({
			accept: '.ajax-thread-container',
		}).sortable({
			connectWith : $messenger,
			items       : '.ajax-thread-container',
			handle      : '.ajax-thread-toggle',
			placeholder : 'ajax-thread-placeholder',
			helper      : 'clone',
			revert      : 125,
			scroll      : false,
			start       : function(event, ui){
				var $placeholder  = $(ui.placeholder),
					$placeholder2 = $('<div class="ajax-thread-placeholder2"></div>');
				
				$body.addClass('ajax-sortable-active');
				
				$placeholder2.css({
					height       : 0,
				});
				
				$placeholder.after($placeholder2);
			},
			change      : function(event, ui) {
				var $placeholder  = $(ui.placeholder),
					$placeholder2 = $threads.children('.ajax-thread-placeholder2');
				
				$placeholder.css({
					height       : 0,
				});
				
				$placeholder.stop(true, true).animate({
					height       : 58,
				}, 125);
				
				$placeholder2.css({
					height       : 58,
				});
				
				$placeholder2.stop(true, true).animate({
					height       : 0,
				}, 125, 'swing', function() {
					$placeholder.after($placeholder2);
				});
			},
			stop        : function(event, ui) {
				var $item = $(ui.item),
					$placeholder  = $threads.children('.ajax-thread-placeholder'),
					$placeholder2 = $threads.children('.ajax-thread-placeholder2');
				
				$body.removeClass('ajax-sortable-active');
				
				$placeholder.remove();
				$placeholder2.remove();
				
				if( $item.hasClass('open') ) {
						var $messages = $item.children('.ajax-thread').children('.ajax-thread-messages');
					
					if( $messages.prop('clientHeight') < $messages.prop('scrollHeight') ) {
						$messages.scrollTo( $messages.prop('scrollHeight') );
					}
				}
			},
			out         : function(event, ui) {
			},
		});
		
		$document.on('click', 'a[href^="' + args.thread_base + '"]', function(event) {
			event.preventDefault();
			
			var $this     = $(this),
				thread_id = $this.attr('href').replace(args.thread_base, '').replace(/\D/g,''),
				$thread   = $threads.children('#ajax-thread-' + thread_id);
			
			if( ! $thread.length ) {
				$thread = build_thread({
					thread_id  : thread_id,
					avatar     : $this.parent().children('img.avatar').clone(),
					recipients : [
						{
							display_name : $this.parent().children('a:not(:first-child)').attr('title'),
							permalink    : $this.parent().children('a:not(:first-child)').attr('href'),
						}
					],
				});
				
				$thread.addClass('collapsing');
				$threads.prepend($thread);
				
				setTimeout(function() {
					$thread.removeClass('collapsing');
				}, 0);
				
				setTimeout(function() {
					var $wrap = $thread.children('.ajax-thread');
					
					if( $thread.hasClass('open') ) {
						$wrap.focus();
						$wrap.children('.ajax-thread-reply').children('textarea').focus();
					} else {
						$thread.children('.ajax-thread-toggle').trigger('click');
					}
				}, 0);
			} else {
				var $wrap = $thread.children('.ajax-thread');
				
				if( $thread.hasClass('open') ) {
					$wrap.focus();
					$wrap.children('.ajax-thread-reply').children('textarea').focus();
				} else {
					$thread.children('.ajax-thread-toggle').trigger('click');
				}
			}
		});
		
		// Push new messages if data has been returned
		$document.on('heartbeat-tick', function(event, data) {
			// Only proceed if we have newest messages
			if ( typeof data.bp_messages_newest_messages != 'undefined' ) {
				$.each( data.bp_messages_newest_messages.threads, function(key, thread) {
					var $thread = $threads.children('#ajax-thread-' + thread.thread_id);
					
					if( ! $thread.length ) {
						$thread = build_thread({
							thread_id    : thread.thread_id,
							avatar       : thread.recipients[thread.last_sender_id].avatar,
							messages     : thread.messages,
							recipients   : thread.recipients,
							unread_count : thread.unread_count,
						});
						
						$threads.prepend($thread);
					} else {
						var $messages = $thread.children('.ajax-thread').children('.ajax-thread-messages'),
							$toggle   = $thread.children('.ajax-thread-toggle');
							$count    = $toggle.children('.unread-count');
							messages  = thread.messages;
							/*messages  = $.map(thread.messages, function(message) {
								return message;
							});*/
						
						messages.splice(0, messages.length - Number( thread.unread_count ));
						
						$.each(thread.messages, function(key, message) {
							var $message = $messages.children('#ajax-thread-message-' + message.id);
							
							if( $message.length ) {
								return true;
							}
							
							$message = $('<li class="ajax-thread-message" id="ajax-thread-message-' + message.id + '"></li>');
							
							if( message.type == 'emoji' ) {
								$message.addClass('ajax-emoji-message');
							}
							
							if( args.user_id == message.sender_id ) {
								$message.addClass('sent-by-me');
							}
							
							$message.html(message.message);
							
							$messages.append($message);
						});
						
						if( $messages.prop('clientHeight') < $messages.prop('scrollHeight') ) {
							$messages.scrollTo( $messages.prop('scrollHeight') );
							
							if( $messages.parent().find('.ajax-thread-messages:hover').length ) {
								$body.addClass('ajax-thread-hover');
							}
						}
						
						if( thread.unread_count ) {
							if( $thread.children('.ajax-thread').is(':focus') || $thread.children('.ajax-thread').children('.ajax-thread-reply').children('textarea').is(':focus') ) {
								/*var queueObject = wp.heartbeat.getQueuedItem('bp_ajax_thread_markread'),
									thread_ids  = queueObject ? queueObject.thread_ids : [];
								
								if( thread_ids.indexOf( thread.thread_id ) == -1 ) {
									thread_ids.push( thread.thread_id );
								}
								
								wp.heartbeat.enqueue('bp_ajax_thread_markread', {
									thread_ids : thread_ids,
								});*/
								
								var thread_ids = wp.heartbeat.getQueuedItem('bp_ajax_thread_markread') || [];
								
								if( thread_ids.indexOf( thread.thread_id ) == -1 ) {
									thread_ids.push( thread.thread_id );
								}
								
								wp.heartbeat.enqueue('bp_ajax_thread_markread', thread_ids);
								
								$document.trigger('bp_ajax_thread_markread', [thread.thread_id]);
							} else {
								$thread.addClass('has-unread');
							}
							
							if( ! $count.length ) {
								$count = $('<span class="unread-count"></span>');
								$toggle.append($count);
							}
							
							$count.text( thread.unread_count );
						}
					}
				});
				
				args.nonce = data.bp_messages_newest_messages.nonce;
			}
			
			if ( typeof data.bp_ajax_messages_get_thread != 'undefined' ) {
				var response  = data.bp_ajax_messages_get_thread,
					$thread   = $threads.children('#ajax-thread-' + response.thread_id),
					$messages = $thread.children('.ajax-thread').children('.ajax-thread-messages');
				
				$thread.removeClass('loading-messages');
				
				$thread.find('.ajax-loading-messages').remove();
				
				if( typeof response.error != 'undefined' ) {
				} else {
					$.each(response.messages, function(key, message) {
						var $message = $messages.children('#ajax-thread-message-' + message.id);
						
						if( $message.length ) {
							return true;
						}
						
						$message = $('<li class="ajax-thread-message" id="ajax-thread-message-' + message.id + '"></li>');
						
						if( message.type == 'emoji' ) {
							$message.addClass('ajax-emoji-message');
						}
						
						if( args.user_id == message.sender_id ) {
							$message.addClass('sent-by-me');
						}
						
						$message.html(message.message);
						
						$messages.append($message);
					});
					
					var $lastmessage = $messages.children('.ajax-thread-message').last();
					
					if( $lastmessage.hasClass('sent-by-me') ) {
						var read = [];
						
						$.each(response.recipients, function(key, user) {
							if( user.user_id == args.user_id ) {
								return true;
							}
							
							var unread_count = parseInt(user.unread_count, 10);
							
							if( ! unread_count ) {
								read.push(user.display_name);
							}
						});
						
						if( read.length ) {
							var $read = $('<span class="ajax-message-read-status"></span>').html('<i class="fa fa-check"></i> Read by %s'.replace('%s', read.join(', ')))
							
							$lastmessage.addClass('has-read-status');
							
							$lastmessage.prepend($read);
						}
					}
					
					if( $messages.prop('clientHeight') < $messages.prop('scrollHeight') ) {
						$messages.scrollTo( $messages.prop('scrollHeight') );
						
						if( $messages.parent().find('.ajax-thread-messages:hover').length ) {
							$body.addClass('ajax-thread-hover');
						}
					}
				}
			}
			
			if( typeof data.bp_ajax_thread_markread != 'undefined' ) {
				//var response = data.bp_ajax_thread_markread;
				
				//if( typeof response.error != 'undefined' ) {
					//var thread_ids = response.thread_ids;
					var thread_ids = data.bp_ajax_thread_markread;
					
					$.each(thread_ids, function(index, thread_id) {
						$thread = $threads.children('#ajax-thread-' + thread_id),
						$thread.removeClass( 'has-unread' );
						$thread.children('.ajax-thread-toggle').children('.unread-count').remove();
					});
				//} else {
				//}
			}
			
			if( typeof data.bp_ajax_messages_send_reply != 'undefined' ) {
				var response  = data.bp_ajax_messages_send_reply;
				
				$.each(response, function(index, message) {
					var $thread = $threads.children('#ajax-thread-' + message.thread_id);
					
					if( ! $thread.length ) {
						$thread = $threads.children('.ajax-thread-container[data-recipients="' + message.recipients.join(',') + '"]');
						$thread.prop('data-recipients', false);
						$thread.attr('id', 'ajax-thread-' + message.thread_id );
						
						$subject = $thread.children('.ajax-thread').children('.ajax-thread-header').children('.ajax-thread-subject');
						$subject.attr('href', args.thread_base + message.thread_id + '/');
						$subject.off('click');
					}
					
					var $messages = $thread.children('.ajax-thread').children('.ajax-thread-messages'),
						$message  = $messages.children('.ajax-thread-message.sent-by-me.loading').first();
					
					if( typeof message.error != 'undefined' ) {
						if( $message.length ) {
							$message.removeClass('loading').addClass('error');
						}
					} else {
						if( ! $message.length ) {
							$message = $('<li class="ajax-thread-message sent-by-me" id="ajax-thread-message-' + message.id + '"></li>');
						}
						
						$message.removeClass('loading').attr('id', 'ajax-thread-message-' + message.id);
						
						if( message.type == 'emoji' ) {
							$message.addClass('ajax-emoji-message');
						}
						
						$message.html( message.message ).appendTo($messages);
						
						if( $messages.prop('clientHeight') < $messages.prop('scrollHeight') ) {
							$messages.scrollTo( $messages.prop('scrollHeight') );
							
							if( $messages.parent().find('.ajax-thread-messages:hover').length ) {
								$body.addClass('ajax-thread-hover');
							}
						}
					}
				});
			}
			
			if( typeof data.bp_ajax_messages_member_suggestions != 'undefined' ) {
				var members = data.bp_ajax_messages_member_suggestions.members,
					$input  = $messenger.children('.ajax-messenger-content').children('.ajax-messenger-panels').children('.compose').children('.ajax-messenger-panel-content').children('.ajax-messenger-send-to').children('input[type="text"]'),
					cache   = $input.data('cache'),
					terms   = data.bp_ajax_messages_member_suggestions.search_terms;
				
				$input.removeClass('searching');
				
				cache[terms] = members;
				
				$input.data('cache', cache);
				
				build_suggestions_list(members);
			}
			
			if( typeof data.bp_ajax_messages_message_threads != 'undefined' ) {
				var threads       = data.bp_ajax_messages_message_threads.threads,
					box           = data.bp_ajax_messages_message_threads.box,
					max_num_pages = data.bp_ajax_messages_message_threads.max_num_pages,
					from_search   = typeof data.bp_ajax_messages_message_threads.from_search != 'undefined';
				
				if( from_search ) {
					var $input = $messenger.children('.ajax-messenger-content').children('.ajax-messenger-panels').children('.' + box).children('.ajax-messenger-panel-search').children('input[type="search"]'),
						cache  = $input.data('cache'),
						terms  = data.bp_ajax_messages_message_threads.search_terms;
					
					$input.removeClass('searching');
					
					cache[terms] = threads;
					
					$input.data('cache', cache);
				}
				
				build_threads_list(threads, box, max_num_pages, from_search);
			}
			
			if( typeof data.bp_ajax_messages_friends_list != 'undefined' ) {
				var members       = data.bp_ajax_messages_friends_list.members,
					max_num_pages = data.bp_ajax_messages_friends_list.max_num_pages,
					from_search   = typeof data.bp_ajax_messages_friends_list.from_search != 'undefined';
				
				if( from_search ) {
					var $input = $messenger.children('.ajax-messenger-content').children('.ajax-messenger-panels').children('.friends').children('.ajax-messenger-panel-search').children('input[type="search"]'),
						cache  = $input.data('cache'),
						terms  = data.bp_ajax_messages_friends_list.search_terms;
					
					$input.removeClass('searching');
					
					cache[terms] = members;
					
					$input.data('cache', cache);
				}
				
				build_members_list(members, max_num_pages, from_search, 'friends');
			}
			
			if( typeof data.bp_ajax_messages_members_list != 'undefined' ) {
				var members       = data.bp_ajax_messages_members_list.members,
					max_num_pages = data.bp_ajax_messages_members_list.max_num_pages,
					from_search   = typeof data.bp_ajax_messages_members_list.from_search != 'undefined';
				
				if( from_search ) {
					var $input = $messenger.children('.ajax-messenger-content').children('.ajax-messenger-panels').children('.members').children('.ajax-messenger-panel-search').children('input[type="search"]'),
						cache  = $input.data('cache'),
						terms  = data.bp_ajax_messages_members_list.search_terms;
					
					$input.removeClass('searching');
					
					cache[terms] = members;
					
					$input.data('cache', cache);
				}
				
				build_members_list(members, max_num_pages, from_search, 'members');
			}
			
			if( typeof data.bp_ajax_messages_groups_list != 'undefined' ) {
				var groups        = data.bp_ajax_messages_groups_list.groups,
					max_num_pages = data.bp_ajax_messages_groups_list.max_num_pages,
					from_search   = typeof data.bp_ajax_messages_groups_list.from_search != 'undefined';
				
				if( from_search ) {
					var $input = $messenger.children('.ajax-messenger-content').children('.ajax-messenger-panels').children('.groups').children('.ajax-messenger-panel-search').children('input[type="search"]'),
						cache  = $input.data('cache'),
						terms  = data.bp_ajax_messages_groups_list.search_terms;
					
					$input.removeClass('searching');
					
					cache[terms] = groups;
					
					$input.data('cache', cache);
				}
				
				build_groups_list(groups, max_num_pages, from_search);
			}
			
			if( typeof data.bp_ajax_messages_group_members_list != 'undefined' ) {
				var group         = data.bp_ajax_messages_group_members_list.group,
					members       = data.bp_ajax_messages_group_members_list.members,
					max_num_pages = data.bp_ajax_messages_group_members_list.max_num_pages,
					from_search   = typeof data.bp_ajax_messages_group_members_list.from_search != 'undefined';
				
				if( from_search ) {
					var $input = $messenger.children('.ajax-messenger-content').children('.ajax-messenger-panels').children('.groups').children('.ajax-messenger-panel-content').children('#ajax-messenger-group-' + group).children('.ajax-messenger-group-members-search').children('input[type="search"]'),
						cache  = $input.data('cache'),
						terms  = data.bp_ajax_messages_group_members_list.search_terms;
					
					$input.removeClass('searching');
					
					cache[terms] = members;
					
					$input.data('cache', cache);
				}
				
				build_members_list(members, max_num_pages, from_search, 'groups', group);
			}
		});
	});
})(jQuery);