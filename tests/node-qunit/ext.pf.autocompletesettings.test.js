require( './autocompleteSettings.js' );
require( '../../libs/ext.pf.select2.base.js' );
require( '../../libs/ext.pf.select2.tokens.js' );
require( '../../libs/PF_ComboBoxDataSource.js' );

// The settings of a field are "name" or, for a list, "name,list[,delimiter]".
// The name of the source may contain commas itself.
QUnit.module( 'autocomplete settings with a comma in the source name', {
	beforeEach: function () {
		mw.config = {
			get: ( key ) => key === 'wgPageFormsFieldProperties' ? { Base: 'Base property' } : null
		};
		mw.util = { wikiScript: () => '/api.php' };
	}
} );

function tokensWithSettings( settings ) {
	$( '<select id="input_1"></select>' )
		.attr( 'autocompletedatatype', 'category' )
		.attr( 'autocompletesettings', settings )
		.appendTo( document.body );
	const tokens = new pageforms.select2.tokens();
	tokens.id = 'input_1';
	return tokens;
}

[
	[ 'Cats, big,list', 'Cats, big' ],
	[ 'Cats, big,list,,', 'Cats, big' ],
	[ 'Cats, big,list,;', 'Cats, big' ],
	[ 'Cats,list,;', 'Cats' ]
].forEach( ( [ settings, source ] ) => {
	QUnit.test( 'tokens request the whole source name for "' + settings + '"', ( assert ) => {
		const url = tokensWithSettings( settings ).getAjaxOpts().url;

		assert.strictEqual( new URL( url, 'http://localhost' ).searchParams.get( 'category' ), source );
	} );
} );

[
	[ 'Cats, big,list', ',' ],
	[ 'Cats, big,list,,', ',' ],
	[ 'Cats, big,list,;', ';' ],
	[ 'Cats', ',' ]
].forEach( ( [ settings, delimiter ] ) => {
	QUnit.test( 'tokens find the delimiter in "' + settings + '"', ( assert ) => {
		const tokens = tokensWithSettings( settings );

		assert.strictEqual( tokens.getDelimiter( $( '#input_1' ) ), delimiter );
	} );
} );

QUnit.test( 'a dependent tokens field keeps the comma in its property name', ( assert ) => {
	const tokens = tokensWithSettings( 'Has size, in m,list,,' );

	assert.strictEqual( tokens.getDependentFieldOpts( 'Base' ).prop, 'Has size, in m' );
} );

QUnit.test( 'a dependent combobox keeps the comma in its property name', ( assert ) => {
	$( '<input id="input_2" name="T[f]">' )
		.attr( 'autocompletesettings', 'Has size, in m' )
		.appendTo( document.body );
	const dataSource = new pageforms.ComboBoxDataSource( { inputId: 'input_2' } );

	assert.strictEqual( dataSource.getDependentFieldOpts( 'Base' ).prop, 'Has size, in m' );
} );
