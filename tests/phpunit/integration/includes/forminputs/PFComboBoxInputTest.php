<?php

declare( strict_types=1 );

use MediaWiki\Extension\PageForms\FormCounters;
use MediaWiki\Title\Title;
use OOUI\BlankTheme;

/**
 * @covers \PFComboBoxInput
 * @group Database
 */
class PFComboBoxInputTest extends MediaWikiIntegrationTestCase {

	protected function setUp(): void {
		parent::setUp();
		\OOUI\Theme::setSingleton( new BlankTheme() );

		FormCounters::current()->tabIndex = 1;
		FormCounters::current()->fieldNum = 1;
	}

	/**
	 * Regression test: when `values from property` is used for a plain string-type SMW property,
	 * the possible_values array is numerically indexed ([0 => 'Foo', 1 => 'Bar', ...]).
	 * The DisplayTitle canonical-value override must NOT fire in this case — array_search()
	 * would return the numeric index (e.g. 2) instead of the actual value string, causing the
	 * option's value attribute to be set to "2" and subsequently saving "2" instead of the
	 * original text value on re-edit.
	 *
	 * The fix: skip the override unless possible_values has string keys
	 * (i.e. is a [canonicalTitle => displayTitle] map).
	 */
	public function testGetHtmlDoesNotReplaceValueWithIndexForNumericPossibleValues(): void {
		$curValue = 'Project Planning';
		$possibleValues = [ 'Alpha Meeting', 'Beta Discussion', 'Project Planning', 'Team Sync' ];

		$otherArgs = [
			'possible_values' => $possibleValues,
			'values from property' => 'Meeting Subject',
		];

		$html = PFComboBoxInput::getHTML( $curValue, 'Meeting[Subject]', false, false, $otherArgs );

		// The selected option must carry the actual text, not the numeric index "2".
		$this->assertStringNotContainsString(
			'value="2"',
			$html,
			'Option value must not be the numeric array index of the current value'
		);
		$this->assertStringContainsString(
			'Project Planning',
			$html,
			'Current value text must appear in the rendered HTML'
		);
	}

	/**
	 * Positive case: when possible_values is a [canonicalTitle => displayTitle] map
	 * (string keys), the selected option's value attribute must be set to the canonical
	 * key so that the JS widget can bootstrap its DisplayTitle↔canonical map from the DOM.
	 */
	public function testGetHtmlSetsCanonicalValueForDisplayTitleMap(): void {
		$curValue = 'My Display Title';
		$possibleValues = [
			'CanonicalPageA' => 'Another Page',
			'CanonicalPageB' => 'My Display Title',
			'CanonicalPageC' => 'Third Page',
		];

		$otherArgs = [
			'possible_values' => $possibleValues,
			'values from property' => 'SomePage',
		];

		$html = PFComboBoxInput::getHTML( $curValue, 'Field[Name]', false, false, $otherArgs );

		$this->assertStringContainsString(
			'value="CanonicalPageB"',
			$html,
			'Option value must be the canonical key from the display-title map'
		);
	}

	/**
	 * Regression test: when possible_values is a [canonicalTitle =>
	 * displayTitle] map and the current value is the canonical title (as
	 * stored on the page), the rendered option's label must be the resolved
	 * display title, not the raw canonical value. PossibleValueList::find()
	 * matching by canonical value must not leave the label untouched.
	 */
	public function testGetHtmlUsesDisplayTitleAsLabelForMatchedCanonicalValue(): void {
		$curValue = 'Person:Rizzo the Rat';
		$possibleValues = [ 'Person:Rizzo the Rat' => 'Rizzo the Rat' ];

		$html = PFComboBoxInput::getHTML( $curValue, 'Field[Name]', false, false, [
			'possible_values' => $possibleValues,
			'values from concept' => 'Active Contacts',
		] );

		$this->assertStringContainsString(
			'value="Person:Rizzo the Rat">Rizzo the Rat<',
			$html,
			'Selected option must carry the canonical value but the display-title label'
		);
	}

	/**
	 * Regression coverage for issue #185: when the current value is a
	 * page-type value that falls outside a truncated 'values from ...' fetch
	 * (so PossibleValueList::find() cannot match it), the fallback option's
	 * label must be the page's DisplayTitle rather than the raw
	 * namespace-prefixed value.
	 */
	public function testGetHtmlUsesDisplayTitleForUnmatchedPageTypeCurrentValue(): void {
		$this->overrideConfigValue( 'RestrictDisplayTitle', false );

		$title = Title::makeTitle( NS_CATEGORY, 'PFComboDisplayTitleFallback' );
		$page = $this->getServiceContainer()->getWikiPageFactory()->newFromTitle( $title );
		$this->editPage( $page, '{{DISPLAYTITLE:Fallback Display Title}}' );
		DeferredUpdates::doUpdates();

		$curValue = 'Category:PFComboDisplayTitleFallback';
		$possibleValues = [ 'CanonicalPageA' => 'Another Page' ];

		$html = PFComboBoxInput::getHTML( $curValue, 'Field[Name]', false, false, [
			'possible_values' => $possibleValues,
			'values from category' => 'SomeCategory',
		] );

		$this->assertStringContainsString( 'value="' . $curValue . '"', $html );
		$this->assertStringContainsString( 'Fallback Display Title', $html );
		$this->assertStringNotContainsString( '>' . $curValue . '<', $html );
	}

	/**
	 * Regression coverage: a plain Page-type field with no 'values from ...'
	 * clause at all (possible_values stays empty) must still resolve the
	 * current value's DisplayTitle - mirroring PFTextInput's fallback for
	 * the same scenario (see PFTextInputTest::
	 * testGetHtmlDisabledPageValueShowsDisplayTitleNotCanonicalValue()).
	 * Previously the canonical-value override block was skipped entirely
	 * whenever possible_values was empty, regardless of property_type.
	 */
	public function testGetHtmlUsesDisplayTitleForPageValueWithNoValuesFromList(): void {
		$this->overrideConfigValue( 'RestrictDisplayTitle', false );

		$title = Title::makeTitle( NS_CATEGORY, 'PFComboNoValuesFromDisplayTitle' );
		$page = $this->getServiceContainer()->getWikiPageFactory()->newFromTitle( $title );
		$this->editPage( $page, '{{DISPLAYTITLE:No Values From Display Title}}' );
		DeferredUpdates::doUpdates();

		$curValue = 'Category:PFComboNoValuesFromDisplayTitle';

		$html = PFComboBoxInput::getHTML( $curValue, 'Field[Name]', false, true, [
			'possible_values' => [],
			'property_type' => '_wpg',
		] );

		$this->assertStringContainsString( 'value="' . $curValue . '"', $html );
		$this->assertStringContainsString( 'No Values From Display Title', $html );
		$this->assertStringNotContainsString( '>' . $curValue . '<', $html );
	}

	/**
	 * The attribute is the source name that the JavaScript sends to the API and uses to find
	 * the loaded values, so it must be the name itself, without any escaping besides HTML.
	 */
	public function testGetHtmlKeepsApostropheInAutocompleteSettings(): void {
		$html = PFComboBoxInput::getHTML( '', 'TestField', false, false, [
			'possible_values' => [],
			'values from category' => "PFCombo's category",
		] );

		$this->assertStringContainsString( 'autocompletesettings="PFCombo&#039;s category"', $html );
	}

	public function testGetHtmlMandatoryAddsMandatoryFieldSpanClassToWrapper(): void {
		$html = PFComboBoxInput::getHTML( '', 'TestField', true, false, [ 'possible_values' => [] ] );

		$this->assertStringContainsString( 'class="comboboxSpan mandatoryFieldSpan"', $html );
	}

	public function testGetHtmlNonMandatoryOmitsMandatoryFieldSpanClassFromWrapper(): void {
		$html = PFComboBoxInput::getHTML( '', 'TestField', false, false, [ 'possible_values' => [] ] );

		$this->assertStringContainsString( 'class="comboboxSpan"', $html );
		$this->assertStringNotContainsString( 'mandatoryFieldSpan', $html );
	}
}
