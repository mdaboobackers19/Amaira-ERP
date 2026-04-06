// hooks/useDebounce.js
// Returns a debounced version of the value.
// The debounced value only updates after `delay` ms of inactivity.
//
// Usage:
//   const debouncedSearch = useDebounce(searchInput, 200)
//   // use debouncedSearch for filtering/API calls

import { useState, useEffect } from 'react'

export function useDebounce(value, delay = 200) {
  const [debouncedValue, setDebouncedValue] = useState(value)

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])

  return debouncedValue
}

export default useDebounce
