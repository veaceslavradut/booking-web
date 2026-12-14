import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { EmptyState, ErrorState, LoadingState } from '../../../components/PageState';
import { useToast } from '../../../components/toast/toastContext';
import { useBookingCalendar } from '../../booking/hooks/useBookingCalendar';
import { ActiveBadge } from '../components/ActiveBadge';
import { StaffDetailsForm } from '../components/StaffDetailsForm';
import { WorkingHoursForm } from '../components/WorkingHoursForm';
import { useAdminServices } from '../hooks/useAdminServices';
import { useAdminStaffMember } from '../hooks/useAdminStaff';
import { useReplaceWorkingHours, useUpdateStaff } from '../hooks/useStaffMutations';
import type { UpdateStaffValues, WorkingHoursValues } from '../schemas';
import type { AdminStaff } from '../types';
import { fromWorkingHoursForm } from '../workingHours';
import styles from './AdminPages.module.css';

const LIST = '/admin/staff';

/** Details, services and weekly working hours of one staff member. */
export function StaffEditorPage() {
  const { id = '' } = useParams();
  const loaded = useAdminStaffMember(id);
  const catalog = useAdminServices();
  const calendar = useBookingCalendar();
  const { updateStaff } = useUpdateStaff();
  const { replaceWorkingHours } = useReplaceWorkingHours();
  const toast = useToast();
  // The latest saved state, shown without waiting for the refetch. It applies only on top of
  // the load it was made from, so the refetched member replaces it.
  const [saved, setSaved] = useState<{ base: AdminStaff | null; member: AdminStaff } | null>(null);
  const member =
    saved?.base === loaded.member && saved.member.id === id ? saved.member : loaded.member;

  async function saveDetails(values: UpdateStaffValues) {
    const result = await updateStaff(id, values);
    if (result.error) return result.error;
    setSaved({ base: loaded.member, member: result.member });
    toast.show({ tone: 'success', message: `${result.member.fullName} saved.` });
    return null;
  }

  async function saveHours(values: WorkingHoursValues) {
    const result = await replaceWorkingHours(id, fromWorkingHoursForm(values));
    if (result.error) return result.error;
    setSaved({ base: loaded.member, member: result.member });
    toast.show({ tone: 'success', message: 'Working hours saved.' });
    return null;
  }

  const back = (
    <Link to={LIST} className={styles.back}>
      ← All staff
    </Link>
  );

  if (loaded.loading || catalog.loading) return <LoadingState label="Loading the staff member…" />;
  if (loaded.error && loaded.error.code !== 'NOT_FOUND') {
    return (
      <ErrorState
        title="Could not load the staff member"
        message={loaded.error.message}
        onRetry={loaded.retry}
      />
    );
  }
  if (!member) {
    return (
      <EmptyState
        title="Staff member not found"
        message="Check the link and try again."
        action={back}
      />
    );
  }

  return (
    <div className={styles.page}>
      {back}
      <h1 className={styles.heading}>
        {member.fullName} <ActiveBadge active={member.active} />
      </h1>
      {catalog.error ? (
        // Without the catalog, saving details could drop services; working hours still work.
        <ErrorState
          title="Could not load services"
          message={`Details can be edited once services load. ${catalog.error.message}`}
          onRetry={catalog.refresh}
        />
      ) : (
        <StaffDetailsForm
          key={`details-${member.id}`}
          member={member}
          services={catalog.services}
          onSubmit={saveDetails}
        />
      )}
      <section className={styles.section}>
        <WorkingHoursForm
          key={`hours-${member.id}`}
          hours={member.workingHours}
          onSubmit={saveHours}
          timeZone={calendar.calendar?.timeZone}
        />
      </section>
    </div>
  );
}
