import { useEffect, useRef, useState } from 'react'
import Select from 'react-select'
import { sdlSelectStyles } from '../../../../shared/components/form/SDLReactSelect'

/*
 * Search-as-you-type select. Once at least `minLength` characters are typed and the user pauses
 * for SEARCH_DELAY_MS, `search(text)` (a promise of options, e.g. an API call) supplies the
 * matches; typing more searches again the same way. With fewer characters the menu says what to
 * do ("Type at least 3 letters...").
 *
 * Works like SDLReactSelect: `value` is the raw value and onChange(value, option) gets the raw
 * value plus the chosen option. `valueOption` is the option to show for `value` when it was set
 * from outside the field (e.g. a row picked in a list), since it may not be in the results.
 */
const SEARCH_DELAY_MS = 400

const SDLSearchSelect = ({
  value,
  valueOption = null,
  onChange,
  search,
  minLength = 3,
  minLengthMessage = `Type at least ${minLength} letters`,
  noResultsMessage = 'No results found',
  placeholder = 'Search',
  isClearable = true,
  isDisabled = false,
  isLoading = false,
  hasError = false,
  width = '100%'
}) => {
  const [inputValue, setInputValue] = useState('')
  const [searchedText, setSearchedText] = useState('')
  const [results, setResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState('')
  // The chosen option, kept so it still shows after the results change.
  const [selected, setSelected] = useState(null)
  const timerRef = useRef(null)
  // Number of the latest search; a late reply to an older one is ignored.
  const searchIdRef = useRef(0)

  const cancelSearch = () => {
    clearTimeout(timerRef.current)
    searchIdRef.current += 1
  }

  useEffect(() => cancelSearch, [])

  const text = inputValue.trim()
  const hasValue = value !== undefined && value !== null && value !== ''
  const matches = option => option && String(option.value) === String(value)
  const selectedOption = !hasValue
    ? null
    : matches(selected)
      ? selected
      : matches(valueOption)
        ? valueOption
        : null
  // Results are listed for the text they were searched with (or, with the box empty, the last
  // search is shown again); editing the text starts a new search.
  const showResults = searchedText !== '' && (text === '' || text === searchedText)

  const runSearch = async searchText => {
    const searchId = searchIdRef.current
    let options = []
    let message = ''
    try {
      options = (await search(searchText)) || []
    } catch (error) {
      message = error?.message || 'Unable to search.'
    }
    if (searchId !== searchIdRef.current) return
    setResults(options)
    setSearchError(message)
    setSearchedText(searchText)
    setSearching(false)
  }

  const handleInputChange = next => {
    setInputValue(next)
    const nextText = next.trim()
    if (nextText === text) return

    cancelSearch()
    // Too short, or these results are already here (a failed search is tried again).
    if (nextText.length < minLength || (nextText === searchedText && !searchError)) {
      setSearching(false)
      return
    }
    setSearching(true)
    timerRef.current = setTimeout(() => runSearch(nextText), SEARCH_DELAY_MS)
  }

  const handleKeyDown = event => {
    // Enter picks an option; with none listed yet it must not submit a surrounding form.
    if (event.key === 'Enter' && (searching || !showResults)) event.preventDefault()
  }

  const noOptionsMessage = () => {
    if (searching) return 'Searching...'
    if (text.length < minLength) return minLengthMessage
    return searchError || noResultsMessage
  }

  return (
    <div style={{ width, minWidth: width, maxWidth: width, flexShrink: 0 }}>
      <Select
        value={selectedOption}
        options={showResults && !searching ? results : []}
        inputValue={inputValue}
        // Cleared (as usual) when an option is picked or the field loses focus.
        onInputChange={handleInputChange}
        onChange={option => {
          setSelected(option || null)
          onChange?.(option ? option.value : '', option || null)
        }}
        onKeyDown={handleKeyDown}
        // The search already matched the text; don't filter the results again.
        filterOption={null}
        noOptionsMessage={noOptionsMessage}
        loadingMessage={() => 'Searching...'}
        placeholder={placeholder}
        isClearable={isClearable}
        isDisabled={isDisabled}
        isLoading={isLoading || searching}
        styles={sdlSelectStyles(hasError)}
        menuPortalTarget={document.body}
        menuPosition='fixed'
        classNamePrefix='sdl-rs'
      />
    </div>
  )
}

export default SDLSearchSelect
