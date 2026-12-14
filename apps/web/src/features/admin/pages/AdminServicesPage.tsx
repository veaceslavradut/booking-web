import { useRef, useState } from 'react';
import { Button } from '../../../components/Button';
import { ButtonLink } from '../../../components/ButtonLink';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { EmptyState, ErrorState, LoadingState } from '../../../components/PageState';
import { useToast } from '../../../components/toast/toastContext';
import { formatDuration, formatPrice } from '../../../lib/format';
import { ActiveBadge } from '../components/ActiveBadge';
import { ADMIN_LIST_SIZE } from '../api';
import { useAdminServices } from '../hooks/useAdminServices';
import { useDeactivateService, useSaveService } from '../hooks/useServiceMutations';
import type { AdminService } from '../types';
import styles from './AdminPages.module.css';

export function AdminServicesPage() {
  const { services, total, loading, error, refresh } = useAdminServices();
  const { deactivateService, deactivating } = useDeactivateService();
  const { saveService } = useSaveService();
  const toast = useToast();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [toDeactivate, setToDeactivate] = useState<AdminService | null>(null);
  const [activating, setActivating] = useState<string | null>(null);

  async function confirmDeactivate() {
    if (!toDeactivate) return;
    const error = await deactivateService(toDeactivate.id);
    setToDeactivate(null);
    refresh();
    if (error) {
      toast.show({ tone: 'error', message: error.message });
      return;
    }
    toast.show({ tone: 'success', message: `${toDeactivate.name} is no longer bookable.` });
  }

  async function activate(service: AdminService) {
    setActivating(service.id);
    const { id, name, description, durationMinutes, price } = service;
    const result = await saveService(id, {
      name,
      description: description ?? '',
      durationMinutes,
      price,
      active: true,
    });
    setActivating(null);
    if (result.error) {
      toast.show({ tone: 'error', message: result.error.message });
      return;
    }
    // The row's button is replaced, so keep focus on the page instead of losing it.
    titleRef.current?.focus();
    refresh();
    toast.show({ tone: 'success', message: `${name} can be booked again.` });
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 ref={titleRef} tabIndex={-1} className={styles.title}>
          Services
        </h1>
        <ButtonLink to="/admin/services/new">New service</ButtonLink>
      </header>

      {loading && <LoadingState label="Loading services…" />}
      {error && (
        <ErrorState title="Could not load services" message={error.message} onRetry={refresh} />
      )}
      {!loading && !error && services.length === 0 && (
        <EmptyState
          title="No services yet"
          message="Add the first service customers can book."
          action={<ButtonLink to="/admin/services/new">New service</ButtonLink>}
        />
      )}
      {!loading && !error && services.length > 0 && (
        <>
          {total > ADMIN_LIST_SIZE && (
            <p className={styles.muted}>
              Showing the first {ADMIN_LIST_SIZE} of {total} services.
            </p>
          )}
          <ul className={styles.list} aria-label="Services">
            {services.map((service) => (
              <li
                key={service.id}
                className={service.active ? styles.item : `${styles.item} ${styles.inactive}`}
              >
                <div className={styles.main}>
                  <h2 className={styles.name}>
                    {service.name} <ActiveBadge active={service.active} />
                  </h2>
                  <p className={styles.meta}>
                    {`${formatDuration(service.durationMinutes)} · ${formatPrice(service.price)}`}
                  </p>
                </div>
                <div className={styles.actions}>
                  <ButtonLink
                    to={`/admin/services/${service.id}`}
                    variant="secondary"
                    aria-label={`Edit ${service.name}`}
                  >
                    Edit
                  </ButtonLink>
                  {service.active ? (
                    <Button
                      variant="ghost"
                      aria-label={`Deactivate ${service.name}`}
                      onClick={() => {
                        setToDeactivate(service);
                      }}
                    >
                      Deactivate
                    </Button>
                  ) : (
                    <Button
                      variant="ghost"
                      aria-label={`Activate ${service.name}`}
                      loading={activating === service.id}
                      onClick={() => {
                        void activate(service);
                      }}
                    >
                      Activate
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <ConfirmDialog
        open={toDeactivate !== null}
        onOpenChange={(open) => {
          if (!open) setToDeactivate(null);
        }}
        title={`Deactivate ${toDeactivate?.name ?? 'this service'}?`}
        description="Customers will no longer see it or book it. Existing bookings are kept, and you can activate it again later."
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
