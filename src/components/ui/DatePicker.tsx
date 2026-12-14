'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from 'lucide-react';
import classNames from 'classnames';
import { dayjs, toDayjs, today, DATE_FORMAT, DISPLAY_FORMAT, parseDateInput } from '@/utils/dates';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';

export interface DatePickerProps {
  value: string;
  onChange: (date: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  required?: boolean;
}

const INPUT_PLACEHOLDER = 'éééé.hh.nn.';

function formatInputValue(dateStr: string): string {
  if (!dateStr) return '';
  const parsed = toDayjs(dateStr);
  return parsed.isValid() ? parsed.format(DISPLAY_FORMAT) : '';
}

export const DatePicker: React.FC<DatePickerProps> = ({
  value,
  onChange,
  placeholder = 'Válassz dátumot',
  className = '',
  disabled = false,
  required = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(() => (value ? toDayjs(value) : dayjs()));
  const [inputText, setInputText] = useState(() => formatInputValue(value));
  const [isFocused, setIsFocused] = useState(false);
  const [inputInvalid, setInputInvalid] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const selectedDate = value ? toDayjs(value) : null;

  useEffect(() => {
    if (!isFocused) {
      setInputText(formatInputValue(value));
      setInputInvalid(false);
    }
  }, [value, isFocused]);

  useEffect(() => {
    if (value) setCurrentMonth(toDayjs(value));
  }, [value]);

  const commitInput = (): boolean => {
    const trimmed = inputText.trim();
    if (!trimmed) {
      onChange('');
      setInputText('');
      setInputInvalid(false);
      return true;
    }

    const parsed = parseDateInput(trimmed);
    if (parsed === null) {
      setInputInvalid(true);
      setInputText(formatInputValue(value));
      return false;
    }

    onChange(parsed);
    setInputText(formatInputValue(parsed));
    setInputInvalid(false);
    setCurrentMonth(toDayjs(parsed));
    return true;
  };

  const calendarDays = (() => {
    const monthStart = currentMonth.startOf('month');
    const monthEnd = currentMonth.endOf('month');
    const startDate = monthStart.startOf('isoWeek');
    const endDate = monthEnd.endOf('isoWeek');
    const days = [];
    let cursor = startDate;
    while (cursor.isBefore(endDate) || cursor.isSame(endDate, 'day')) {
      days.push(cursor);
      cursor = cursor.add(1, 'day');
    }
    return days;
  })();

  const renderHeader = () => (
    <div className="mb-2 flex items-center justify-between gap-2">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={() => setCurrentMonth((m) => m.subtract(1, 'month'))}
        className="text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft size={16} />
      </Button>
      <div className="min-w-0 truncate text-sm font-bold leading-snug capitalize text-[#211D33]">
        {currentMonth.format('YYYY. MMMM')}
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={() => setCurrentMonth((m) => m.add(1, 'month'))}
        className="text-muted-foreground hover:text-foreground"
      >
        <ChevronRight size={16} />
      </Button>
    </div>
  );

  const renderDays = () => {
    const days = ['H', 'K', 'Sze', 'Cs', 'P', 'Szo', 'V'];
    return (
      <div className="grid grid-cols-7 mb-1">
        {days.map((day) => (
          <div
            key={day}
            className="py-1 text-center text-[11px] font-bold leading-none text-[#6E6A82] uppercase tracking-wider"
          >
            {day}
          </div>
        ))}
      </div>
    );
  };

  const renderCells = () => {
    const monthStart = currentMonth.startOf('month');
    const todayDate = dayjs();

    return (
      <div className="grid grid-cols-7 gap-0.5">
        {calendarDays.map((cellDate) => {
          const isSelected = selectedDate?.isSame(cellDate, 'day') ?? false;
          const isCurrentMonth = cellDate.isSame(monthStart, 'month');
          const isToday = cellDate.isSame(todayDate, 'day');

          return (
            <button
              key={cellDate.format(DATE_FORMAT)}
              type="button"
              onClick={() => {
                onChange(cellDate.format(DATE_FORMAT));
                setInputText(cellDate.format(DISPLAY_FORMAT));
                setInputInvalid(false);
                setIsOpen(false);
              }}
              className={classNames(
                'h-11 lg:h-9 flex items-center justify-center text-[13px] leading-none tabular-nums rounded-[8px] transition-colors touch-manipulation',
                isSelected && 'bg-[#6D5DF6] text-white font-bold',
                !isSelected && isToday && 'border border-[#6D5DF6] text-[#5748D6] font-bold',
                !isSelected && !isToday && 'hover:bg-[#F4F2FE] text-[#211D33] active:bg-[#EFEDFD]',
                !isCurrentMonth && !isSelected && 'opacity-35',
              )}
            >
              {cellDate.format('D')}
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <div className={classNames('relative w-full', className)}>
        <div
          className={classNames(
            'flex w-full items-center gap-2 min-h-11 px-3 bg-white border border-[#E6E3F2] rounded-[8px] text-[#211D33]',
            'transition-colors text-sm touch-manipulation',
            (isOpen || isFocused) && !disabled && 'border-ring ring-2 ring-ring/30',
            inputInvalid && 'border-destructive ring-2 ring-destructive/20',
            disabled && 'opacity-50 pointer-events-none cursor-not-allowed',
          )}
        >
          <PopoverTrigger asChild>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Naptár megnyitása"
              onClick={(e) => {
                if (isOpen) {
                  e.preventDefault();
                  setIsOpen(false);
                }
              }}
              className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center text-[#6E6A82] transition-colors hover:text-[#211D33] lg:-ml-0.5 lg:h-auto lg:w-auto"
            >
              <CalendarIcon size={16} />
            </button>
          </PopoverTrigger>
          <input
            ref={inputRef}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            spellCheck={false}
            disabled={disabled}
            required={required}
            aria-invalid={inputInvalid}
            placeholder={placeholder === 'Válassz dátumot' ? INPUT_PLACEHOLDER : placeholder}
            value={inputText}
            onChange={(e) => {
              setInputText(e.target.value);
              setInputInvalid(false);
              if (!isOpen) setIsOpen(true);
            }}
            onFocus={() => setIsFocused(true)}
            onBlur={() => {
              setIsFocused(false);
              commitInput();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (commitInput()) setIsOpen(false);
              }
              if (e.key === 'Escape') {
                setInputText(formatInputValue(value));
                setInputInvalid(false);
                setIsOpen(false);
                inputRef.current?.blur();
              }
              if (e.key === 'ArrowDown' && !isOpen) {
                e.preventDefault();
                setIsOpen(true);
              }
            }}
            className="flex-1 min-w-0 bg-transparent outline-none text-[#211D33] max-lg:text-base leading-normal placeholder:text-muted-foreground"
          />
          {value && (
            <button
              type="button"
              tabIndex={-1}
              aria-label="Dátum törlése"
              className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center text-muted-foreground transition-colors hover:text-destructive lg:-mr-0 lg:h-auto lg:w-auto lg:p-0.5"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onChange('');
                setInputText('');
                setInputInvalid(false);
                setIsOpen(false);
              }}
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>

      <PopoverContent
        elevated
        align="start"
        className="w-[min(288px,calc(100vw-2rem))] max-lg:w-[min(344px,calc(100vw-1rem))] p-3"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => {
          if (inputRef.current?.contains(e.target as Node)) {
            e.preventDefault();
          }
        }}
      >
        {renderHeader()}
        {renderDays()}
        {renderCells()}
        <div className="mt-3 pt-3 border-t border-[#E6E3F2] flex justify-between gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-destructive hover:text-destructive hover:bg-destructive/10"
            onClick={() => {
              onChange('');
              setInputText('');
              setInputInvalid(false);
              setIsOpen(false);
            }}
          >
            Törlés
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-[#5748D6] hover:text-[#5748D6] hover:bg-[#EFEDFD]"
            onClick={() => {
              const todayValue = today();
              onChange(todayValue);
              setInputText(formatInputValue(todayValue));
              setInputInvalid(false);
              setIsOpen(false);
            }}
          >
            Ma
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
};
