<?php
/**
 * @ingroup PF
 */

use MediaWiki\Extension\PageForms\AutocompleteSettings;
use MediaWiki\Extension\PageForms\FormCounters;
use MediaWiki\Extension\PageForms\FormMarkup;
use MediaWiki\Extension\PageForms\FormTagParser;
use MediaWiki\Extension\PageForms\PossibleValueList;
use MediaWiki\Html\Html;
use MediaWiki\MediaWikiServices;

/**
 * @ingroup PFFormInput
 */
class PFComboBoxInput extends PFFormInput {

	public static function getName(): string {
		return 'combobox';
	}

	public static function getOtherPropTypesHandled() {
		return [ '_wpg', '_str' ];
	}

	public static function getHTML( $cur_value, $input_name, $is_mandatory, $is_disabled, array $other_args ) {
		global $wgPageFormsEDSettings;
		$counters = FormCounters::current();

		$className = 'pfComboBox';
		if ( $is_mandatory ) {
			$className .= ' mandatoryField';
		}
		if ( array_key_exists( 'class', $other_args ) ) {
			$className .= ' ' . $other_args['class'];
		}

		if ( array_key_exists( 'size', $other_args ) ) {
			$size = intval( $other_args['size'] );
			if ( $size == 0 ) {
				$size = 35;
			}
		} else {
			$size = 35;
		}
		if ( array_key_exists( 'values from external data', $other_args ) ) {
			$autocompleteSettings = 'external data';
			$remoteDataType = null;
			if ( array_key_exists( 'origName', $other_args ) ) {
				$name = $other_args['origName'];
			} else {
				$name = $input_name;
			}
			$wgPageFormsEDSettings[$name] = [];
			if ( $other_args['values from external data'] != null ) {
				$wgPageFormsEDSettings[$name]['title'] = $other_args['values from external data'];
			}
			if ( array_key_exists( 'image', $other_args ) ) {
				$repoGroup = MediaWikiServices::getInstance()->getRepoGroup();
				$image_param = $other_args['image'];
				$wgPageFormsEDSettings[$name]['image'] = $image_param;
				global $edgValues;
				for ( $i = 0; $i < count( $edgValues[$image_param] ); $i++ ) {
					$image = $edgValues[$image_param][$i];
					if ( !str_starts_with( $image, 'http' ) ) {
						$file = $repoGroup->findFile( $image );
						if ( $file ) {
							$url = $file->getFullUrl();
							$edgValues[$image_param][$i] = $url;
						} else {
							$edgValues[$image_param][$i] = "";
						}
					}
				}
			}
			if ( array_key_exists( 'description', $other_args ) ) {
				$wgPageFormsEDSettings[$name]['description'] = $other_args['description'];
				if ( !array_key_exists( 'size', $other_args ) ) {
					// Set larger default size if description is also there
					$size = '80';
				}
			}
		} else {
			[ $autocompleteSettings, $remoteDataType, $delimiter ] =
				AutocompleteSettings::forField( $other_args, false );
			// The attribute is there, empty, for a field without a source: the JavaScript expects it.
			$autocompleteSettings ??= '';
		}

		$input_id = 'input_' . $counters->fieldNum;

		$inputAttrs = [
			'id' => $input_id,
			'name' => $input_name,
			'class' => $className,
			'tabindex' => $counters->tabIndex,
			'autocompletesettings' => $autocompleteSettings,
			'value' => $cur_value,
			'data-size' => $size * 6,
			'style' => 'width:' . $size * 6 . 'px',
		];
		// ==== GESINN PATCH BEGIN ====
		// handle disabled state when param `restricted` is used in form definition
		// that makes the field read-only
		if ( $is_disabled ) {
			$inputAttrs['disabled'] = 'disabled';
		}
		// ==== GESINN PATCH END ====

		if ( array_key_exists( 'origName', $other_args ) ) {
			$inputAttrs['origname'] = $other_args['origName'];
		}
		if ( array_key_exists( 'existing values only', $other_args ) ) {
			$inputAttrs['existingvaluesonly'] = 'true';
		}
		if ( array_key_exists( 'placeholder', $other_args ) ) {
			$inputAttrs['placeholder'] = $other_args['placeholder'];
		}
		if ( $remoteDataType !== null ) {
			$inputAttrs['autocompletedatatype'] = $remoteDataType;
		}

		$innerDropdown = '';

		if ( !$is_mandatory || $cur_value === '' ) {
			$innerDropdown .= "	<option value=\"\"></option>\n";
		}
		$possible_values = $other_args['possible_values'];
		if ( $possible_values == null ) {
			// If it's a Boolean property, display 'Yes' and 'No'
			// as the values.
			if ( array_key_exists( 'property_type', $other_args ) && $other_args['property_type'] == '_boo' ) {
				$possible_values = [
					FormTagParser::getWordForYesOrNo( true ),
					FormTagParser::getWordForYesOrNo( false ),
				];
			} else {
				$possible_values = [];
			}
		}

		// Make sure that the current value always shows up when the form is first
		// displayed. For remote fields (concept/category/namespace/property) with
		// UseDisplayTitle enabled, $cur_value is already the display title but the
		// canonical page title must be preserved in the value attribute so that the
		// JS widget can bootstrap its DisplayTitle↔canonical maps from the DOM and
		// skip the init AJAX call. Without this the JS would only have the display
		// title and would need to query the API just to learn the canonical title.
		$optionAttrs = [ 'selected' => true ];
		$optionLabel = $cur_value;
		// The canonical-value override applies whenever $possible_values is a
		// [canonicalTitle => displayTitle] map (string keys). For plain string-type
		// properties the array is numerically indexed, so is_string(array_key_first())
		// is false and the override is skipped — preventing PossibleValueList from
		// returning a numeric index and corrupting the saved value on re-edit.
		if ( $cur_value !== null && $cur_value !== '' && $possible_values !== []
			&& is_string( array_key_first( $possible_values ) ) ) {
			$possibleValueList = new PossibleValueList( $possible_values );
			$match = $possibleValueList->find( $cur_value );
			if ( $match !== null ) {
				$optionAttrs['value'] = $match->getValue();
				$optionLabel = $match->getLabel();
			} else {
				// $cur_value sorted outside the truncated 'values from ...' fetch
				// window and was not found - fall back to a resolved clean label
				// (DisplayTitle or bare title) instead of the raw stored value.
				$optionLabel = $possibleValueList->resolveMissingLabel( $cur_value );
			}
		} elseif ( $is_disabled ) {
			// No 'values from ...' list is configured for this field at all (e.g. a
			// plain Page-type relation field) - there is no JS widget running to
			// resolve the DisplayTitle client-side while disabled, so do it here.
			$optionLabel = PossibleValueList::resolveDisabledDisplayValue( $cur_value, null, $other_args );
		}
		$innerDropdown .= Html::element( 'option', $optionAttrs, $optionLabel );

		$inputText = Html::rawElement( 'select', $inputAttrs, $innerDropdown );

		if ( array_key_exists( 'uploadable', $other_args ) && $other_args['uploadable'] == true ) {
			if ( array_key_exists( 'default filename', $other_args ) ) {
				$default_filename = $other_args['default filename'];
			} else {
				$default_filename = '';
			}

			$inputText .= PFTextInput::uploadableHTML(
				$input_id, $delimiter = null, $default_filename, $cur_value, $other_args
			);
		}

		$spanID = 'span_' . $counters->fieldNum;
		$spanClass = self::buildSpanClass( 'comboboxSpan', $is_mandatory );

		if ( array_key_exists( 'show on select', $other_args ) ) {
			$spanClass .= ' pfShowIfSelected';
			FormMarkup::setShowOnSelect( $other_args['show on select'], $spanID );
		}

		$spanAttrs = [
			'id' => $spanID,
			'class' => $spanClass,
			'data-input-type' => 'combobox'
		];
		$text = Html::rawElement( 'span', $spanAttrs, $inputText );
		if ( array_key_exists( 'feeds to map', $other_args ) ) {
			global $wgPageFormsMapsWithFeeders;
			$targetMapName = $other_args['feeds to map'];
			if ( array_key_exists( 'part_of_multiple', $other_args ) ) {
				$targetMapName = str_replace( '[', '[num][', $targetMapName );
			}
			$mapField = Html::rawElement( 'input', [
				'class' => 'combobox_map_feed',
				'data-feeds-to-map' => $targetMapName,
				'style' => 'display:none;'
			] );
			$wgPageFormsMapsWithFeeders[$targetMapName] = true;
			$text .= $mapField;
		}
		return $text;
	}

	public static function getParameters() {
		$params = parent::getParameters();
		$params[] = [
			'name' => 'size',
			'type' => 'int',
			'description' => wfMessage( 'pf_forminputs_size' )->text()
		];
		$params = array_merge( $params, PFEnumInput::getValuesParameters() );
		$params[] = [
			'name' => 'existing values only',
			'type' => 'boolean',
			'description' => wfMessage( 'pf_forminputs_existingvaluesonly' )->text()
		];
		$params[] = [
			'name' => 'uploadable',
			'type' => 'boolean',
			'description' => wfMessage( 'pf_forminputs_uploadable' )->text()
		];
		$params[] = [
			'name' => 'default filename',
			'type' => 'string',
			'description' => wfMessage( 'pf_forminputs_defaultfilename' )->text()
		];
		return $params;
	}

	/**
	 * Returns the HTML code to be included in the output page for this input.
	 * @return string
	 */
	public function getHtmlText(): string {
		return self::getHTML(
			$this->mCurrentValue,
			$this->mInputName,
			$this->mIsMandatory,
			$this->mIsDisabled,
			$this->mOtherArgs
		);
	}

	public function getResourceModuleNames() {
		return [ 'ext.pageforms.ooui.combobox' ];
	}
}
