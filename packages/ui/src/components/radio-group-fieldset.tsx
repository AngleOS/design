"use client";

import * as React from "react";
import { useId } from "react";
import { cn } from "../lib/utils.js";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from "./field.js";
import { RadioGroup, RadioGroupItem } from "./radio-group.js";

export type RadioGroupOption<T extends string = string> = {
  value: T;
  label: React.ReactNode;
  description?: React.ReactNode;
  disabled?: boolean;
};

export type RadioGroupFieldSetLayout = "vertical" | "card";

export type RadioGroupFieldSetProps<T extends string = string> = Omit<
  React.ComponentProps<typeof FieldSet>,
  "children" | "defaultValue" | "onChange"
> & {
  /** The fieldset's `<legend>`, also naming the `RadioGroup` through `aria-labelledby`. */
  legend: React.ReactNode;
  /** Legend size: `"label"` (`text-sm`, default, matching form field labels) or `"legend"` (`text-base`). */
  legendVariant?: "label" | "legend";
  /** Optional hint shown under the legend and wired into `RadioGroup`'s `aria-describedby`. */
  description?: React.ReactNode;
  /** Validation error shown in `FieldError` under the options; sets `aria-invalid` and wires `aria-describedby`. */
  error?: React.ReactNode;
  /** Marks the group invalid even without an inline `error` message. */
  invalid?: boolean;
  /** Options rendered in order. */
  options: readonly RadioGroupOption<T>[];
  /** Controlled selected value (`""` when nothing is selected yet). */
  value?: NoInfer<T> | "";
  /** Uncontrolled initial selected value. */
  defaultValue?: NoInfer<T>;
  /** Called with the picked option's value. */
  onValueChange?: (value: NoInfer<T>) => void;
  /** Form field name submitted with a native `<form>`. */
  name?: string;
  /** Marks the radio group required for native form validation. */
  required?: boolean;
  /** Option layout: stacked radio rows (`"vertical"`, default) or bordered selectable cards (`"card"`). */
  layout?: RadioGroupFieldSetLayout;
  /** Selection haptic for items in this group: on by default, off with `haptics={false}` or `level="off"`. */
  haptics?: boolean;
  /** Extra classes for the inner `RadioGroup` container. */
  groupClassName?: string;
};

function hasContent(node: React.ReactNode): boolean {
  return node !== undefined && node !== null && node !== false && node !== "";
}

/**
 * Accessible radio group inside a `<fieldset>` + `<legend>`, wired with `aria-labelledby`, optional description,
 * inline error state, and vertical or selectable card option layouts.
 */
function RadioGroupFieldSet<T extends string = string>({
  id,
  legend,
  legendVariant = "label",
  description,
  error,
  invalid = false,
  options,
  value,
  defaultValue,
  onValueChange,
  name,
  required,
  disabled = false,
  layout = "vertical",
  haptics,
  className,
  groupClassName,
  "aria-describedby": ariaDescribedBy,
  ...props
}: RadioGroupFieldSetProps<T>) {
  const generatedId = useId();
  const baseId = id ?? generatedId;
  const legendId = `${baseId}-legend`;
  const hasDescription = hasContent(description);
  const hasError = hasContent(error);
  const descriptionId = hasDescription ? `${baseId}-description` : undefined;
  const errorId = hasError ? `${baseId}-error` : undefined;
  const isInvalid = Boolean(invalid || hasError);
  const describedBy = [ariaDescribedBy, descriptionId, errorId].filter(Boolean).join(" ") || undefined;
  const anyOptionHasDescription = options.some((option) => hasContent(option.description));

  return (
    <FieldSet
      id={id}
      disabled={disabled}
      data-layout={layout}
      data-invalid={isInvalid || undefined}
      className={className}
      {...props}
    >
      <FieldLegend variant={legendVariant} id={legendId}>
        {legend}
      </FieldLegend>
      {hasDescription && <FieldDescription id={descriptionId}>{description}</FieldDescription>}
      <RadioGroup
        aria-labelledby={legendId}
        aria-describedby={describedBy}
        aria-invalid={isInvalid || undefined}
        value={value}
        defaultValue={defaultValue}
        onValueChange={onValueChange ? (next) => onValueChange(next as T) : undefined}
        name={name}
        required={required}
        disabled={disabled}
        haptics={haptics}
        className={cn(layout === "vertical" && anyOptionHasDescription && "gap-3", groupClassName)}
      >
        {options.map((option, index) => {
          const optionId = `${baseId}-option-${index}`;
          const optionLabelId = `${optionId}-label`;
          const hasOptionDescription = hasContent(option.description);
          const optionDescriptionId = hasOptionDescription ? `${optionId}-description` : undefined;
          const optionDisabled = Boolean(disabled || option.disabled);

          if (layout === "card") {
            return (
              <FieldLabel
                key={option.value}
                htmlFor={optionId}
                className={cn(
                  optionDisabled ? "cursor-not-allowed" : "cursor-pointer",
                  isInvalid && "not-has-data-checked:border-destructive/50",
                )}
              >
                <Field orientation="horizontal" data-disabled={optionDisabled || undefined}>
                  <RadioGroupItem
                    id={optionId}
                    value={option.value}
                    disabled={optionDisabled}
                    aria-labelledby={optionLabelId}
                    aria-describedby={optionDescriptionId}
                    aria-invalid={isInvalid || undefined}
                  />
                  <FieldContent>
                    <FieldTitle id={optionLabelId}>{option.label}</FieldTitle>
                    {hasOptionDescription && (
                      <FieldDescription id={optionDescriptionId}>{option.description}</FieldDescription>
                    )}
                  </FieldContent>
                </Field>
              </FieldLabel>
            );
          }

          return (
            <Field
              key={option.value}
              orientation="horizontal"
              data-disabled={optionDisabled || undefined}
            >
              <RadioGroupItem
                id={optionId}
                value={option.value}
                disabled={optionDisabled}
                aria-describedby={optionDescriptionId}
                aria-invalid={isInvalid || undefined}
              />
              {hasOptionDescription ? (
                <FieldContent>
                  <FieldLabel htmlFor={optionId}>{option.label}</FieldLabel>
                  <FieldDescription id={optionDescriptionId}>{option.description}</FieldDescription>
                </FieldContent>
              ) : (
                <FieldLabel
                  htmlFor={optionId}
                  className={cn(!anyOptionHasDescription && "font-normal")}
                >
                  {option.label}
                </FieldLabel>
              )}
            </Field>
          );
        })}
      </RadioGroup>
      {hasError && <FieldError id={errorId}>{error}</FieldError>}
    </FieldSet>
  );
}

export { RadioGroupFieldSet };
