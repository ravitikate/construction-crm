'use client';

import { Children, isValidElement, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

function optionText(children) {
  if (typeof children === 'string' || typeof children === 'number') return String(children);
  if (Array.isArray(children)) return children.map(optionText).join('');
  if (isValidElement(children)) return optionText(children.props.children);
  return '';
}

function readOptions(children) {
  const options = [];
  const add = (child, group = '') => {
    if (!isValidElement(child)) return;
    if (child.type === 'optgroup') {
      Children.forEach(child.props.children, (nested) => add(nested, child.props.label || ''));
      return;
    }
    if (child.type !== 'option') return;
    const label = optionText(child.props.children);
    options.push({
      value: String(child.props.value ?? label),
      label,
      disabled: !!child.props.disabled,
      group,
    });
  };
  Children.forEach(children, (child) => add(child));
  return options;
}

export default function SearchableSelect({
  children,
  className = 'input',
  style,
  value,
  defaultValue,
  onChange,
  disabled = false,
  required = false,
  name,
  multiple = false,
  id,
  title,
  placeholder = 'Select…',
  onSearchQuery,
  ...ariaProps
}) {
  const options = useMemo(() => readOptions(children), [children]);
  const [internalValue, setInternalValue] = useState(defaultValue ?? (multiple ? [] : ''));
  const selectedValue = value !== undefined ? value : internalValue;
  const nativeValue = selectedValue ?? (multiple ? [] : '');
  const selectedValues = multiple
    ? (Array.isArray(selectedValue) ? selectedValue.map(String) : [])
    : [String(selectedValue ?? '')];
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [position, setPosition] = useState(null);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const searchRef = useRef(null);
  const generatedId = useId();
  const menuId = `searchable-select-${generatedId}`;

  const emptyOption = options.find((option) => option.value === '');
  const selectedOptions = options.filter((option) => selectedValues.includes(option.value));
  const selectedLabel = multiple
    ? selectedOptions.map((option) => option.label).join(', ')
    : selectedOptions[0]?.label || emptyOption?.label || placeholder;
  const filteredOptions = options.filter((option) => (
    `${option.label} ${option.value} ${option.group}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
  ));

  const updatePosition = () => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect || typeof window === 'undefined') return;
    const maxHeight = Math.min(280, window.innerHeight - 16);
    const width = Math.min(Math.max(rect.width, 220), window.innerWidth - 16);
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
    const opensAbove = rect.bottom + maxHeight + 4 > window.innerHeight && rect.top > maxHeight;
    setPosition({
      top: opensAbove ? Math.max(8, rect.top - maxHeight - 4) : rect.bottom + 4,
      left,
      width,
      maxHeight,
    });
  };

  const close = () => {
    setOpen(false);
    setQuery('');
    setPosition(null);
  };

  const openMenu = () => {
    if (disabled) return;
    updatePosition();
    setOpen(true);
  };

  const selectOption = (option) => {
    if (option.disabled) return;
    let nextValue = option.value;
    if (multiple) {
      const current = new Set(selectedValues);
      if (current.has(option.value)) current.delete(option.value);
      else current.add(option.value);
      nextValue = Array.from(current);
    } else {
      close();
    }
    if (value === undefined) setInternalValue(nextValue);
    const selected = options.filter((item) => (Array.isArray(nextValue) ? nextValue : [nextValue]).includes(item.value));
    onChange?.({
      target: {
        value: multiple ? (selected[0]?.value || '') : nextValue,
        selectedOptions: selected.map((item) => ({ value: item.value, text: item.label, label: item.label })),
      },
    });
  };

  useEffect(() => {
    if (!open) return undefined;
    const dismissOutside = (event) => {
      if (!rootRef.current?.contains(event.target) && !menuRef.current?.contains(event.target)) close();
    };
    const reposition = () => updatePosition();
    document.addEventListener('pointerdown', dismissOutside);
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    const focusTimer = setTimeout(() => searchRef.current?.focus(), 0);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside);
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
      clearTimeout(focusTimer);
    };
  }, [open]);

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      close();
      triggerRef.current?.focus();
    }
    if (event.key === 'Enter' && !multiple) {
      event.preventDefault();
      const first = filteredOptions.find((option) => !option.disabled);
      if (first) selectOption(first);
    }
  };

  return (
    <div ref={rootRef} className="searchable-select" style={style}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        className={`searchable-select-trigger ${className}`}
        disabled={disabled}
        title={title}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={menuId}
        aria-required={required || undefined}
        {...ariaProps}
        onClick={() => (open ? close() : openMenu())}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            if (open) searchRef.current?.focus();
            else openMenu();
          }
        }}
      >
        <span className="searchable-select-value">{selectedLabel}</span>
        <span className="searchable-select-chevron" aria-hidden="true" />
      </button>
      <select
        className="searchable-select-native"
        name={name}
        value={nativeValue}
        multiple={multiple}
        required={required}
        disabled={disabled}
        aria-hidden="true"
        tabIndex={-1}
        onInvalid={(event) => {
          event.preventDefault();
          openMenu();
          triggerRef.current?.focus();
        }}
        onChange={() => {}}
      >
        {children}
      </select>
      {open && position && typeof document !== 'undefined' && createPortal(
        <div
          ref={menuRef}
          id={menuId}
          className="searchable-select-menu"
          role="listbox"
          aria-multiselectable={multiple || undefined}
          style={{
            top: position.top,
            left: position.left,
            width: position.width,
            maxHeight: position.maxHeight,
          }}
          onKeyDown={handleKeyDown}
        >
          <input
            ref={searchRef}
            className="input sm searchable-select-search"
            type="search"
            value={query}
            placeholder="Type to search…"
            aria-label="Search options"
            onChange={(event) => {
              setQuery(event.target.value);
              onSearchQuery?.(event.target.value);
            }}
          />
          <div className="searchable-select-options">
            {filteredOptions.map((option) => (
              <button
                key={`${option.group}:${option.value}`}
                type="button"
                role="option"
                aria-selected={selectedValues.includes(option.value)}
                className="searchable-select-option"
                disabled={option.disabled}
                onClick={() => selectOption(option)}
              >
                {multiple && <span className={`searchable-select-check ${selectedValues.includes(option.value) ? 'selected' : ''}`} />}
                <span>{option.label}</span>
              </button>
            ))}
            {filteredOptions.length === 0 && <div className="searchable-select-empty">No matching options</div>}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
