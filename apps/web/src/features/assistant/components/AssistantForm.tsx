import { zodResolver } from '@hookform/resolvers/zod';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Alert } from '../../../components/Alert';
import { Button } from '../../../components/Button';
import { TextAreaField } from '../../../components/TextAreaField';
import type { AppError } from '../../../lib/errors';
import { applyFieldErrors } from '../../../lib/forms';
import { EXAMPLE_REQUESTS } from '../assistantText';
import { assistantSchema, MAX_REQUEST_LENGTH, type AssistantValues } from '../schemas';
import styles from './AssistantForm.module.css';

interface AssistantFormProps {
  onAsk: (message: string) => Promise<AppError | null>;
  /** While a suggestion is being booked, a new answer must not replace it. */
  disabled?: boolean;
}

/** The free-text request, with examples that fill it in and ask in one click. */
export function AssistantForm({ onAsk, disabled = false }: AssistantFormProps) {
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<AssistantValues>({
    resolver: zodResolver(assistantSchema),
    mode: 'onTouched',
    defaultValues: { message: '' },
  });

  const busy = isSubmitting || disabled;
  // Safari sends the Enter that confirms an IME composition after compositionend, with
  // isComposing false; this flag skips that one key press.
  const compositionJustEnded = useRef(false);

  const submit = handleSubmit(async ({ message }) => {
    setFormError(null);
    const error = await onAsk(message);
    if (error && !applyFieldErrors(error, ['message'], setError)) setFormError(error.message);
  });

  return (
    <form
      className={styles.form}
      noValidate
      aria-label="Ask the assistant"
      onSubmit={(event) => {
        void submit(event);
      }}
    >
      {formError && <Alert tone="error">{formError}</Alert>}
      <TextAreaField
        label="What would you like to book?"
        hint="Mention the service, and if you like a day, a time and a specialist."
        placeholder="e.g. Haircut on Friday after 6pm with Anna"
        maxLength={MAX_REQUEST_LENGTH}
        error={errors.message?.message}
        onKeyDown={(event) => {
          // Enter asks, as in a chat box; Shift+Enter adds a line.
          if (event.key !== 'Enter' || event.shiftKey) return;
          if (event.nativeEvent.isComposing || compositionJustEnded.current) return;
          event.preventDefault();
          // One request at a time: a second Enter would spend the rate limit.
          if (!busy) void submit();
        }}
        onCompositionEnd={() => {
          compositionJustEnded.current = true;
          setTimeout(() => {
            compositionJustEnded.current = false;
          }, 0);
        }}
        readOnly={busy}
        {...register('message')}
      />
      <div className={styles.row}>
        <Button type="submit" loading={isSubmitting} disabled={disabled}>
          Find free times
        </Button>
      </div>
      <div className={styles.examples}>
        <p id="assistant-examples" className={styles.examplesLabel}>
          Try an example:
        </p>
        <ul aria-labelledby="assistant-examples" className={styles.exampleList}>
          {EXAMPLE_REQUESTS.map((example) => (
            <li key={example}>
              <button
                type="button"
                className={styles.example}
                disabled={busy}
                onClick={() => {
                  setValue('message', example, { shouldValidate: true });
                  void submit();
                }}
              >
                {example}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </form>
  );
}
