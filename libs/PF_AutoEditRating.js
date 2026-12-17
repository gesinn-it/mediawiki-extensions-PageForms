( function( $, mw ) {
	'use strict';

	const api = new mw.Api();

	/**
	 * Read a numeric option from a data attribute. Anything other than a
	 * number falls back to the default: rater-js options are numbers, never
	 * page-controlled markup or strings.
	 *
	 * @param {string|number} value Attribute value
	 * @param {number} fallback Default
	 * @return {number}
	 */
	function numberOption( value, fallback ) {
		const number = parseFloat( value );
		return Number.isFinite( number ) ? number : fallback;
	}

	function sendData( $trigger ) {
		const $autoedit = $trigger.closest( '.autoedit' );
		const $result = $autoedit.find( '.autoedit-result' );

		$result.attr( 'class', 'autoedit-result autoedit-result-wait' );
		$result.text( mw.msg( 'pf-autoedit-wait' ) );

		const data = {
			action: 'pfautoedit',
			query: $autoedit.find( 'form.autoedit-data' ).serialize()
		};

		api.post( data ).then(
			( result ) => {
				$result.empty()
					.append( result.responseText );
				if ( result.status === 200 ) {
					$result.removeClass( 'autoedit-result-wait' )
						.addClass( 'autoedit-result-ok' );
				} else {
					$result.removeClass( 'autoedit-result-wait' )
						.addClass( 'autoedit-result-error' );
				}
			},
			( code, error ) => {
				// pfautoedit returns HTTP 4xx on error; mw.Api rejects with
				// ('http', { xhr, ... })
				const response = code === 'http' ? JSON.parse( error.xhr.responseText ) : error;
				let text = ( response && response.responseText ) || '';
				const errors = ( response && response.errors ) || [];

				for ( let i = 0; i < errors.length; i++ ) {
					text += ' ' + errors[ i ].message;
				}

				$result.empty()
					.append( text );
				$result.removeClass( 'autoedit-result-wait' )
					.addClass( 'autoedit-result-error' );
			}
		);
	}

	function handleAutoEditRating( $trigger, value ) {
		if ( mw.config.get( 'wgUserName' ) === null &&
			!confirm( mw.msg( 'pf_autoedit_anoneditwarning' ) ) ) {
			return;
		}
		const $autoedit = $trigger.closest( '.autoedit' );
		const $editdata = $autoedit.find( 'form.autoedit-data' );
		$editdata.find( '#ratingInput' )
			.attr( 'value', value );
		const targetpage = $editdata.find( 'input[name=target]' )
			.val();
		const confirmEdit = $editdata[ 0 ].classList.contains( 'confirm-edit' );
		if ( confirmEdit ) {
			OO.ui.confirm( mw.msg( 'pf_autoedit_confirm', targetpage ) )
				.then( ( confirmed ) => {
					if ( confirmed ) {
						sendData( $trigger );
					}
				} );
		} else {
			sendData( $trigger );
		}
	}

	$.fn.applyRatingInput = function( fromCalendar ) {
		return this.each( function() {
			const $rating = $( this );
			const starWidth = $rating.attr( 'data-starwidth' );
			if ( starWidth === undefined ) {
				// This is probably because we're in a multiple-instance
				// template "starter", but, in any case, just exit.
				return;
			}

			let curValue = fromCalendar;
			if ( curValue === undefined ) {
				curValue = $rating.attr( 'data-curvalue' );
			}
			curValue = numberOption( curValue, 0 );

			const max = numberOption( $rating.attr( 'data-numstars' ), 5 );
			const step = $rating.attr( 'data-allows-half' ) === undefined ? 1 : 0.5;
			const readOnly = $rating.attr( 'disabled' ) !== undefined;

			// Re-applying the input (for example from a calendar) must not
			// create a second widget on the same element.
			const rater = $rating.data( 'pfRater' );
			if ( rater ) {
				rater.setRating( curValue );
				return;
			}

			$rating.data( 'pfRater', window.raterJs( {
				element: this,
				max: max,
				rating: curValue,
				step: step,
				starSize: numberOption( starWidth, 24 ),
				readOnly: readOnly,
				rateCallback: function( rating, done ) {
					this.setRating( rating );
					handleAutoEditRating( $rating.parent(), rating );
					done();
				}
			} ) );
		} );
	};

	$( () => {
		$( document )
			.find( '.pfRating' )
			.each( function() {
				$( this ).applyRatingInput();
			} );
	} );

}( jQuery, mediaWiki ) );
