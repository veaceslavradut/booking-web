import { useRef, useState } from 'react';
import { Button } from '../../../components/Button';
import { ButtonLink } from '../../../components/ButtonLink';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { EmptyState, ErrorState, LoadingState } from '../../../components/PageState';
import { useToast } from '../../../components/toast/toastContext';
import { ADMIN_LIST_SIZE } from '../api';
import { ActiveBadge } from '../components/ActiveBadge';
import { useAdminStaffList } from '../hooks/useAdminStaff';
import { useDeactivateStaff, useUpdateStaff } from '../hooks/useStaffMutations';
import type { AdminStaff } from '../types';
import { summarizeWeek } from '../workingHours';
import styles from './AdminPages.module.css';

export function AdminStaffPage() {
  const { staff, total, loading, error, refresh } = useAdminStaffList();
  const { deactivateStaff, deactivating } = useDeactivateStaff();
  const { updateStaff } = useUpdateStaff();
  const toast = useToast();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [toDeactivate, setToDeactivate] = useState<AdminStaff | null>(null);
  const [activating, setActivating] = useState<string | null>(null);

  async function confirmDeactivate() {
    if (!toDeactivate) return;
    const error = await deactivateStaff(toDeactivate.id);
    setToDeactivate(null);
    refresh();
    if (error) {
      toast.show({ tone: 'error', message: error.message });
      return;
    }
    toast.show({
      tone: 'success',
      message: `${toDeactivate.fullName} is hidden from customers.`,
    });
  }

  async function activate(member: AdminStaff) {
    setActivating(member.id);
    const result = await updateStaff(member.id, {
      fullName: member.fullName,
      active: true,
      serviceIds: member.services.map((service) => service.id),
    });
    setActivating(null);
    if (result.error) {
      toast.show({ tone: 'error', message: result.error.message });
      return;
    }
    // The row's button is replaced, so keep focus on the page instead of losing it.
    titleRef.current?.focus();
    refresh();
    toast.show({ tone: 'success', message: `${member.fullName} can be booked again.` });
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 ref={titleRef} tabIndex={-1} className={styles.title}>
          Staff
        </h1>
        <ButtonLink to="/admin/staff/new">New staff member</ButtonLink>
      </header>

      {loading && <LoadingState label="Loading staff…" />}
      {error && (
        <ErrorState title="Could not load staff" message={error.message} onRetry={refresh} />
      )}
      {!loading && !error && staff.length === 0 && (
        <EmptyState
          title="No staff yet"
          message="Add the people customers can book."
          action={<ButtonLink to="/admin/staff/new">New staff member</ButtonLink>}
        />
      )}
      {!loading && !error && staff.length > 0 && (
        <>
          {total > ADMIN_LIST_SIZE && (
            <p className={styles.muted}>
              Showing the first {ADMIN_LIST_SIZE} of {total} staff members.
            </p>
          )}
          <ul className={styles.list} aria-label="Staff">
            {staff.map((member) => {
              const week = summarizeWeek(member.workingHours);
              return (
                <li
                  key={member.id}
                  className={member.active ? styles.item : `${styles.item} ${styles.inactive}`}
                >
                  <div className={styles.main}>
                    <h2 className={styles.name}>
                      {member.fullName} <ActiveBadge active={member.active} />
                    </h2>
                    <p className={styles.meta}>
                      {member.services.length > 0
                        ? member.services.map((service) => service.name).join(', ')
                        : 'No services assigned'}
                    </p>
                    <p className={styles.meta}>
                      {week.length > 0 ? week.join(', ') : 'No working hours set'}
                    </p>
                  </div>
                  <div className={styles.actions}>
                    <ButtonLink
                      to={`/admin/staff/${member.id}`}
                      variant="secondary"
                      aria-label={`Edit ${member.fullName}`}
                    >
                      Edit
                    </ButtonLink>
                    {member.active ? (
                      <Button
                        variant="ghost"
                        aria-label={`Deactivate ${member.fullName}`}
                        onClick={() => {
                          setToDeactivate(member);
                        }}
                      >
                        Deactivate
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        aria-label={`Activate ${member.fullName}`}
                        loading={activating === member.id}
                        disabled={activating !== null}
                        onClick={() => {
                          void activate(member);
                        }}
                      >
                        Activate
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <ConfirmDialog
        open={toDeactivate !== null}
        onOpenChange={(open) => {
          if (!open) setToDeactivate(null);
        }}
        title={`Deactivate ${toDeactivate?.fullName ?? 'this staff member'}?`}
        description="Customers will no longer be able to book them. Existing bookings are kept, and they can still sign in to see their schedule. You can activate them again later."
        confirmLabel="Deactivate"
        confirming={deactivating}
        onConfirm={() => {
          void confirmDeactivate();
        }}
        fallbackFocus={titleRef}
        returnFocusToOpener={false}
      />
    </div>
  );
}
