// Puts the real helpers of ext.pf.js for autocomplete settings on global.pageforms. ext.pf.js assigns to the bare
// `pf` variable, which in Node.js is not the same object as global.pageforms.
global.pf = global.pf || {};
require( '../../libs/ext.pf.js' );
global.pageforms = global.pageforms || {};
[ 'parseAutocompleteSettings', 'partOfMultiple', 'nameAttr' ].forEach( ( name ) => {
	global.pageforms[ name ] = global.pf[ name ];
} );
