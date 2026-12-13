import * as AlertDialog from '@radix-ui/react-alert-dialog';
import { useRef, type ReactNode, type RefObject } from 'react';
import { Button } from './Button';
import styles from './ConfirmDialog.module.css';

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  /** The dialog stays open (and the button busy) until the caller closes it. */
  onConfirm: () => void;
  confirming?: boolean;
  tone?: 'danger' | 'primary';
  /** Where focus goes when the opener is gone or `returnFocusToOpener` is false. */
  fallbackFocus?: RefObject<HTMLElement | null>;
  /** Set to false when the action removes or moves the opener, e.g. a cancelled booking. */
  returnFocusToOpener?: boolean;
}

/**
 * A modal confirmation (Radix AlertDialog): focus is trapped inside, Escape and the cancel
 * button close it, and focus returns to the control that opened it (when it still exists).
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  onConfirm,
  confirming = false,
  tone = 'danger',
  fallbackFocus,
  returnFocusToOpener = true,
}: ConfirmDialogProps) {
  // The dialog is opened by state, not by a Radix Trigger, so remember the opener ourselves.
  const opener = useRef<HTMLElement | null>(null);
  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!confirming) onOpenChange(next);
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Overlay className={styles.overlay} />
        <AlertDialog.Content
          className={styles.content}
          onOpenAutoFocus={() => {
            opener.current =
              document.activeElement instanceof HTMLElement ? document.activeElement : null;
          }}
          onCloseAutoFocus={(event) => {
            const target =
              returnFocusToOpener && opener.current?.isConnected
                ? opener.current
                : fallbackFocus?.current;
            if (target) {
              event.preventDefault();
              target.focus();
            }
            opener.current = null;
          }}
        >
          <AlertDialog.Title className={styles.title}>{title}</AlertDialog.Title>
          <AlertDialog.Description asChild>
            <div className={styles.description}>{description}</div>
          </AlertDialog.Description>
          <div className={styles.actions}>
            <AlertDialog.Cancel asChild>
              <Button variant="secondary" disabled={confirming}>
                {cancelLabel}
              </Button>
            </AlertDialog.Cancel>
            <Button variant={tone} loading={confirming} onClick={onConfirm}>
              {confirmLabel}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
