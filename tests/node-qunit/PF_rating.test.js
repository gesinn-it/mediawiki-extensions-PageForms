'use strict';

const sinon = require( 'sinon' );

// Minimal rater-js stand-in — also serves as the fallback when sinon.restore()
// runs in the global afterEach. The stub installed in beforeEach records calls.
window.raterJs = function() {
	return {
		setRating: function() {}
	};
};

require( '../../libs/PF_rating.js' );

QUnit.module( 'PF_rating', {
	beforeEach() {
		sinon.stub( window, 'raterJs' ).callsFake( () => ( {
			setRating: sinon.spy(),
			getRating: sinon.stub().returns( 0 ),
			clear: sinon.spy(),
			dispose: sinon.spy()
		} ) );
	}
} );

function createElement( attrs ) {
	const $el = $( '<div class="pfRating">' );
	Object.keys( attrs ).forEach( ( key ) => {
		if ( attrs[ key ] !== undefined ) {
			$el.attr( key, attrs[ key ] );
		}
	} );
	return $el.appendTo( document.body );
}

function createRatingWithHidden( attrs ) {
	const $parent = $( '<div class="pfRatingWrapper">' ).appendTo( document.body );
	const $hidden = $( '<input type="hidden">' ).appendTo( $parent );
	const $el = createElement( attrs ).appendTo( $parent );
	return { $hidden, $el };
}

function options() {
	return window.raterJs.firstCall.args[ 0 ];
}

// Regression test: PF_rating.js must load without a global `pf`.
QUnit.test( 'module loads without pf global', ( assert ) => {
	const saved = global.pf;
	delete global.pf;
	delete require.cache[ require.resolve( '../../libs/PF_rating.js' ) ];
	let threw = false;
	try {
		require( '../../libs/PF_rating.js' );
	} catch ( e ) {
		threw = true;
	} finally {
		global.pf = saved;
	}
	assert.false( threw, 'module loaded without ReferenceError' );
} );

// ── early return ──────────────────────────────────────────────────────────────

QUnit.test( 'returns early when data-starwidth is absent', ( assert ) => {
	const $el = createElement( {} );

	$el.applyRatingInput();

	assert.false( window.raterJs.called, 'raterJs not called when starwidth missing' );
} );

// ── options ───────────────────────────────────────────────────────────────────

QUnit.test( 'passes the element and numeric options to raterJs', ( assert ) => {
	const $el = createElement( { 'data-starwidth': '24px', 'data-numstars': 5 } );

	$el.applyRatingInput();

	assert.true( window.raterJs.calledOnce );
	assert.strictEqual( options().element, $el[ 0 ], 'element is the DOM node' );
	assert.strictEqual( options().max, 5, 'max = data-numstars as a number' );
	assert.strictEqual( options().starSize, 24, 'starSize parsed from data-starwidth' );
	assert.strictEqual( typeof options().rateCallback, 'function', 'rateCallback supplied' );
} );

// ── rating value sources ──────────────────────────────────────────────────────

QUnit.test( 'uses fromCalendar value when provided', ( assert ) => {
	const $el = createElement( { 'data-starwidth': 20, 'data-numstars': 5, 'data-curvalue': 1 } );

	$el.applyRatingInput( 3 );

	assert.strictEqual( options().rating, 3, 'rating = fromCalendar value' );
} );

QUnit.test( 'reads numeric rating from data-curvalue when no fromCalendar', ( assert ) => {
	const $el = createElement( { 'data-starwidth': 20, 'data-numstars': 5, 'data-curvalue': '4' } );

	$el.applyRatingInput();

	assert.strictEqual( options().rating, 4, 'rating = numeric data-curvalue' );
} );

QUnit.test( 'defaults rating to 0 when data-curvalue is empty or not numeric', ( assert ) => {
	const $empty = createElement( { 'data-starwidth': 20, 'data-curvalue': '' } );
	const $text = createElement( { 'data-starwidth': 20, 'data-curvalue': 'not a number' } );

	$empty.applyRatingInput();
	$text.applyRatingInput();

	assert.strictEqual( window.raterJs.firstCall.args[ 0 ].rating, 0, 'empty value defaults to 0' );
	assert.strictEqual( window.raterJs.secondCall.args[ 0 ].rating, 0, 'non-numeric value defaults to 0' );
} );

// ── allowsHalf / disabled ─────────────────────────────────────────────────────

QUnit.test( 'uses step 1 when data-allows-half is absent', ( assert ) => {
	createElement( { 'data-starwidth': 20, 'data-numstars': 5 } ).applyRatingInput( 2 );

	assert.strictEqual( options().step, 1, 'step = 1 for whole stars only' );
} );

QUnit.test( 'uses step 0.5 when data-allows-half is present', ( assert ) => {
	createElement( {
		'data-starwidth': 20,
		'data-numstars': 5,
		'data-allows-half': '1'
	} ).applyRatingInput( 2 );

	assert.strictEqual( options().step, 0.5, 'step = 0.5 for half stars' );
} );

QUnit.test( 'sets readOnly when the element is disabled', ( assert ) => {
	createElement( { 'data-starwidth': 20, 'disabled': 'disabled' } ).applyRatingInput( 1 );
	assert.true( options().readOnly, 'readOnly = true for disabled="disabled"' );

	createElement( { 'data-starwidth': 20, 'disabled': '' } ).applyRatingInput( 1 );
	assert.true( window.raterJs.secondCall.args[ 0 ].readOnly, 'readOnly = true for disabled=""' );
} );

QUnit.test( 'does not set readOnly when the element is not disabled', ( assert ) => {
	createElement( { 'data-starwidth': 20 } ).applyRatingInput( 1 );

	assert.strictEqual( options().readOnly, false, 'readOnly = false' );
} );

// ── rateCallback ──────────────────────────────────────────────────────────────

QUnit.test( 'rateCallback updates the rater and sibling hidden input', ( assert ) => {
	const { $hidden, $el } = createRatingWithHidden( { 'data-starwidth': 20, 'data-numstars': 5 } );
	$el.applyRatingInput( 3 );

	const instance = window.raterJs.firstCall.returnValue;
	const done = sinon.spy();
	options().rateCallback.call( instance, 4.5, done );

	assert.true( instance.setRating.calledOnceWithExactly( 4.5 ), 'instance.setRating called with rating' );
	assert.strictEqual( $hidden.attr( 'value' ), '4.5', 'hidden input value updated' );
	assert.true( done.calledOnce, 'done called' );
} );

// ── instance reuse ────────────────────────────────────────────────────────────

QUnit.test( 'reuses the cached instance when re-applied from a calendar', ( assert ) => {
	const { $hidden, $el } = createRatingWithHidden( { 'data-starwidth': 20, 'data-numstars': 5 } );
	$el.applyRatingInput( 1 );
	const instance = window.raterJs.firstCall.returnValue;

	$el.applyRatingInput( 4 );

	assert.true( window.raterJs.calledOnce, 'raterJs called only once' );
	assert.true( instance.setRating.calledOnceWithExactly( 4 ), 'existing instance updated' );
	assert.strictEqual( $hidden.attr( 'value' ), '4', 'hidden input updated from calendar' );
} );

// ── security ──────────────────────────────────────────────────────────────────

QUnit.test( 'never reads or passes page-controlled markup to rater-js', ( assert ) => {
	const payload = '<img src=x onerror="window.pfRaterXss = true">';
	const $el = createElement( {
		'data-starwidth': 20,
		'data-numstars': 5,
		'data-curvalue': payload,
		'data-rateyo-star-svg': payload,
		'data-star-svg': payload
	} );

	$el.applyRatingInput();

	const passed = options();
	const markupOptions = Object.keys( passed ).filter( ( key ) => typeof passed[ key ] === 'string' && /[<>]/.test( passed[ key ] ) );
	assert.deepEqual( markupOptions, [], 'no option string contains markup' );
	assert.notOk( Object.keys( passed ).some( ( key ) => /svg|html/i.test( key ) ),
		'no markup-bearing option name' );
	assert.strictEqual( passed.rating, 0, 'non-numeric curValue is not used as a rating' );
	assert.strictEqual( window.pfRaterXss, undefined, 'no handler ran' );
} );
