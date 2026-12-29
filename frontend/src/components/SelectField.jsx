import { useEffect, useId, useRef, useState } from 'react';
import { ASSETS } from '../data/catalogFallback';

export default function SelectField({
  label,
  value,
  onChange,
  options = [],
  placeholder = 'Select an option',
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const wrapRef = useRef(null);
  const triggerRef = useRef(null);
  const labelId = useId();
  const listId = useId();

  const selectedIndex = options.findIndex((opt) => String(opt.value) === String(value));
  const selected = selectedIndex >= 0 ? options[selectedIndex] : null;

  useEffect(() => {
    if (!open) return undefined;
    function handleOutside(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    function handleEsc(e) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  function openMenu(initialIdx) {
    if (disabled || options.length === 0) return;
    const targetIdx =
      typeof initialIdx === 'number'
        ? initialIdx
        : selectedIndex >= 0
          ? selectedIndex
          : 0;
    setActiveIndex(targetIdx);
    setOpen(true);
  }

  function selectOption(opt) {
    onChange(String(opt.value));
    setOpen(false);
    triggerRef.current?.focus();
  }

  function handleTriggerKeyDown(e) {
    if (disabled || options.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        openMenu(selectedIndex >= 0 ? selectedIndex : 0);
      } else {
        setActiveIndex((prev) => (prev + 1) % options.length);
      }
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        openMenu(selectedIndex >= 0 ? selectedIndex : options.length - 1);
      } else {
        setActiveIndex((prev) => (prev <= 0 ? options.length - 1 : prev - 1));
      }
      return;
    }

    if (e.key === 'Home' && open) {
      e.preventDefault();
      setActiveIndex(0);
      return;
    }

    if (e.key === 'End' && open) {
      e.preventDefault();
      setActiveIndex(options.length - 1);
      return;
    }

    if ((e.key === 'Enter' || e.key === ' ') && open) {
      e.preventDefault();
      const target = options[activeIndex];
      if (target) {
        selectOption(target);
      } else {
        setOpen(false);
      }
      return;
    }

    if (e.key === 'Tab' && open) {
      setOpen(false);
    }
  }

  const activeDescendantId =
    open && activeIndex >= 0 && options[activeIndex]
      ? `${listId}-opt-${activeIndex}`
      : undefined;

  return (
    <div className="form-field custom-select" ref={wrapRef}>
      <span id={labelId} className="label-text">
        {label}
      </span>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        className={`input-control custom-select__trigger ${open ? 'custom-select__trigger--open' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={labelId}
        aria-controls={listId}
        aria-activedescendant={activeDescendantId}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={handleTriggerKeyDown}
      >
        <span
          className={`custom-select__value ${!selected ? 'custom-select__value--placeholder' : ''}`}
        >
          {selected ? selected.label : placeholder}
        </span>
        <img
          src={ASSETS.iconChevronDown}
          alt=""
          width="18"
          height="18"
          className={`custom-select__chevron ${open ? 'custom-select__chevron--open' : ''}`}
        />
      </button>

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-labelledby={labelId}
          className="custom-select__menu"
        >
          {options.map((opt, idx) => {
            const isSelected = String(opt.value) === String(value);
            const isActive = idx === activeIndex;
            return (
              <li
                key={String(opt.value)}
                id={`${listId}-opt-${idx}`}
                role="option"
                aria-selected={isSelected}
                className={`custom-select__option ${
                  isSelected ? 'custom-select__option--selected' : ''
                } ${isActive ? 'custom-select__option--active' : ''}`}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => selectOption(opt)}
              >
                {opt.label}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
