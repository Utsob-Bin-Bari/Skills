globalThis.__qa = (() => {
  const fibers = () => {
    const out = []
    const walk = f => {
      while (f) {
        out.push(f)
        if (f.child) walk(f.child)
        f = f.sibling
      }
    }
    for (const root of __REACT_DEVTOOLS_GLOBAL_HOOK__.getFiberRoots(1)) walk(root.current.child)
    return out.reverse()
  }
  const isText = f => f.type === 'RCTText' || f.elementType === 'RCTText'
  const textOf = p =>
    typeof p?.children === 'string' ? p.children : Array.isArray(p?.children) ? p.children.filter(c => typeof c === 'string').join('') : ''
  const handlerFor = (key, name) => {
    for (const f of fibers()) {
      const p = f.memoizedProps
      if (p && typeof p[name] === 'function' && (p.accessibilityLabel === key || p.placeholder === key || p.testID === key)) return p[name]
    }
  }
  const onPressAbove = f => {
    for (; f; f = f.return) if (typeof f.memoizedProps?.onPress === 'function') return f.memoizedProps.onPress
  }

  return {
    texts() {
      const out = new Set()
      for (const f of fibers().reverse()) {
        const p = f.memoizedProps
        if (!p) continue
        const t = isText(f) && textOf(p)
        if (t) out.add(t)
        if (typeof p.placeholder === 'string') out.add(`[ph] ${p.placeholder}${p.value ? ` = ${p.value}` : ''}`)
        if (p.accessibilityLabel) out.add(`[a11y] ${p.accessibilityLabel}${p.accessibilityState?.disabled ? ' (disabled)' : ''}`)
      }
      return [...out]
    },
    press(label, n = 0) {
      const handlers = []
      const add = h => h && !handlers.includes(h) && handlers.push(h)
      for (const f of fibers()) {
        const p = f.memoizedProps
        if (p && (p.accessibilityLabel === label || p.testID === label) && typeof p.onPress === 'function') add(p.onPress)
      }
      for (const f of fibers()) if (isText(f) && textOf(f.memoizedProps).trim() === label) add(onPressAbove(f))
      if (!handlers[n]) return `NOT FOUND ${label} #${n} of ${handlers.length}`
      handlers[n]({ nativeEvent: {} })
      return `pressed ${label} #${n} of ${handlers.length}`
    },
    type(key, value) {
      const h = handlerFor(key, 'onChangeText')
      if (!h) return `NOT FOUND input ${key}`
      h(value)
      return `typed ${key}`
    },
    blur(key) {
      const h = handlerFor(key, 'onBlur')
      if (!h) return `NOT FOUND blur ${key}`
      h({ nativeEvent: {} })
      return `blurred ${key}`
    },
  }
})()
