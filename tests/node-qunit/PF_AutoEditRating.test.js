'use strict';

const sinon = require( 'sinon' );

// Minimal rater-js stand-in — also serves as the fallback when sinon.restore()
// runs in the global afterEach. The stub installed in beforeEach records calls.
window.raterJs = function() {
	return {
		setRating: function() {}
	};
};

// PF_AutoEditRating.js is similar to PF_autoedit.js but drives a rater-js widget.
// It re-defines $.fn.applyRatingInput (different from PF_rating.js's version).

const SCRIPT = '../../libs/PF_AutoEditRating.js';

function freshRequire() {
	delete require.cache[ require.resolve( SCRIPT ) ];
	require( SCRIPT );
}

function createAutoeditRating( opts ) {
	opts = opts || {};
	const $form = $( '<form class="autoedit-data' + ( opts.confirmEdit ? ' confirm-edit' : '' ) + '">' )
		.append( $( '<input type="hidden" name="target">' ).val( opts.target || 'Test Page' ) )
		.append( $( '<input type="hidden" id="ratingInput">' ) );
	const $result = $( '<span class="autoedit-result">' );
	const $trigger = $( '<div class="pfRating">' )
		.attr( { 'data-starwidth': 20, 'data-numstars': 5 } ); // rater-js parent trigger
	const $div = $( '<div class="autoedit">' )
		.append( $form )
		.append( $result )
		.append( $trigger )
		.appendTo( document.body );
	return { $trigger, $result, $form, $div };
}

function options() {
	return window.raterJs.firstCall.args[ 0 ];
}

function selectRating( rating ) {
	const rater = window.raterJs.firstCall.returnValue;
	const done = sinon.spy();
	options().rateCallback.call( rater, rating, done );
	return done;
}

QUnit.module( 'PF_AutoEditRating', {
	beforeEach() {
		mw.msg = sinon.stub().callsFake( ( key ) => key );
		mw.util = { wikiScript: sinon.stub().returns( '/w/api.php' ) };
		mw.config = {
			get: sinon.stub().callsFake( ( key ) => key === 'wgUserName' ? 'TestUser' : null )
		};
		sinon.stub( mw.Api.prototype, 'post' ).returns(
			$.Deferred().resolve( { status: 200, responseText: '' } )
		);
		sinon.stub( window, 'raterJs' ).callsFake( () => ( {
			setRating: sinon.spy(),
			getRating: sinon.stub().returns( 0 ),
			clear: sinon.spy(),
			dispose: sinon.spy()
		} ) );
	}
} );

// ── applyRatingInput defined ───────────────────────────────────────────────────

QUnit.test( 'applyRatingInput is defined on jQuery.fn after load', ( assert ) => {
	freshRequire();
	assert.strictEqual( typeof $.fn.applyRatingInput, 'function' );
} );

// ── options ───────────────────────────────────────────────────────────────────

QUnit.test( 'applyRatingInput passes numeric options to rater-js', ( assert ) => {
	freshRequire();
	const $el = $( '<input class="pfRating">' )
		.attr( { 'data-starwidth': '20px', 'data-numstars': 5, 'data-curvalue': '3' } )
		.appendTo( document.body );

	$el.applyRatingInput();

	assert.true( window.raterJs.calledOnce );
	assert.strictEqual( options().element, $el[ 0 ], 'element is the DOM node' );
	assert.strictEqual( options().rating, 3, 'rating is numeric' );
	assert.strictEqual( options().max, 5, 'max = data-numstars' );
	assert.strictEqual( options().starSize, 20, 'starSize = data-starwidth' );
	assert.strictEqual( options().step, 1, 'step = 1 for whole stars' );
	assert.strictEqual( options().readOnly, false, 'readOnly = false' );
	assert.strictEqual( typeof options().rateCallback, 'function', 'rateCallback supplied' );
} );

QUnit.test( 'applyRatingInput uses step 0.5 when half stars are allowed', ( assert ) => {
	freshRequire();
	const $el = $( '<div class="pfRating">' )
		.attr( { 'data-starwidth': 20, 'data-numstars': 5, 'data-allows-half': '1' } )
		.appendTo( document.body );

	$el.applyRatingInput();

	assert.strictEqual( options().step, 0.5, 'step = 0.5' );
} );

QUnit.test( 'applyRatingInput defaults curValue to 0 when empty', ( assert ) => {
	freshRequire();
	const $el = $( '<div class="pfRating">' )
		.attr( { 'data-starwidth': 20, 'data-numstars': 5, 'data-curvalue': '' } )
		.appendTo( document.body );

	$el.applyRatingInput();

	assert.strictEqual( options().rating, 0 );
} );

QUnit.test( 'reuses the cached instance when the input is re-applied', ( assert ) => {
	freshRequire();
	const $el = $( '<div class="pfRating">' )
		.attr( { 'data-starwidth': 20, 'data-numstars': 5 } )
		.appendTo( document.body );

	$el.applyRatingInput( 2 );
	const instance = window.raterJs.firstCall.returnValue;
	$el.applyRatingInput( 4 );

	assert.true( window.raterJs.calledOnce, 'raterJs called only once' );
	assert.true( instance.setRating.calledOnceWithExactly( 4 ), 'existing instance updated' );
} );

// ── rateCallback / sendData ───────────────────────────────────────────────────

QUnit.test( 'rateCallback updates the rater and sends data on success', ( assert ) => {
	const done = assert.async();
	mw.Api.prototype.post.returns( $.Deferred().resolve( { status: 200, responseText: 'ok' } ) );
	const { $trigger, $result } = createAutoeditRating();
	freshRequire();

	$trigger.applyRatingInput();
	const callbackDone = selectRating( 4 );

	setTimeout( () => {
		assert.true( mw.Api.prototype.post.calledOnce, 'post called' );
		assert.strictEqual( $trigger.closest( '.autoedit' ).find( '#ratingInput' ).attr( 'value' ), '4',
			'ratingInput updated' );
		assert.true( callbackDone.calledOnce, 'done called' );
		setTimeout( () => {
			assert.true( $result[ 0 ].classList.contains( 'autoedit-result-ok' ), 'ok class set' );
			done();
		}, 0 );
	}, 50 );
} );

QUnit.test( 'sendData: api error sets error class', ( assert ) => {
	const done = assert.async();
	mw.Api.prototype.post.returns( $.Deferred().reject(
		'http',
		{ xhr: { responseText: JSON.stringify( { responseText: 'fail', errors: [ { message: 'err' } ] } ) } }
	) );
	const { $trigger, $result } = createAutoeditRating();
	freshRequire();

	$trigger.applyRatingInput();
	selectRating( 2 );

	setTimeout( () => {
		setTimeout( () => {
			assert.true( $result[ 0 ].classList.contains( 'autoedit-result-error' ), 'error class set' );
			done();
		}, 0 );
	}, 50 );
} );

QUnit.test( 'anon user declining confirm aborts sendData', ( assert ) => {
	const done = assert.async();
	mw.config.get = sinon.stub().returns( null ); // anon
	global.confirm = sinon.stub().returns( false );
	const { $trigger } = createAutoeditRating();
	freshRequire();

	$trigger.applyRatingInput();
	selectRating( 3 );

	setTimeout( () => {
		assert.false( mw.Api.prototype.post.called, 'post not called when anon declines' );
		done();
	}, 50 );
} );

// ── security ──────────────────────────────────────────────────────────────────

QUnit.test( 'never passes page-controlled markup to rater-js', ( assert ) => {
	freshRequire();
	const payload = '<img src=x onerror="window.pfAutoEditRaterXss = true">';
	const $el = $( '<div class="pfRating">' )
		.attr( {
			'data-starwidth': 20,
			'data-numstars': 5,
			'data-curvalue': payload,
			'data-rateyo-star-svg': payload,
			'data-star-svg': payload
		} )
		.appendTo( document.body );

	$el.applyRatingInput();

	const passed = options();
	const markupOptions = Object.keys( passed ).filter( ( key ) => typeof passed[ key ] === 'string' && /[<>]/.test( passed[ key ] ) );
	assert.deepEqual( markupOptions, [], 'no option string contains markup' );
	assert.notOk( Object.keys( passed ).some( ( key ) => /svg|html/i.test( key ) ),
		'no markup-bearing option name' );
	assert.strictEqual( passed.rating, 0, 'non-numeric curValue is not used as a rating' );
	assert.strictEqual( window.pfAutoEditRaterXss, undefined, 'no handler ran' );
} );
