import { Link, useNavigate } from 'react-router';
import { ErrorState, LoadingState } from '../../../components/PageState';
import { useToast } from '../../../components/toast/toastContext';
import { CreateStaffForm } from '../components/CreateStaffForm';
import { useAdminServices } from '../hooks/useAdminServices';
import { useCreateStaff } from '../hooks/useStaffMutations';
import type { CreateStaffValues } from '../schemas';
import styles from './AdminPages.module.css';

const LIST = '/admin/staff';

export function NewStaffPage() {
  const catalog = useAdminServices();
  const { createStaff } = useCreateStaff();
  const toast = useToast();
  const navigate = useNavigate();

  async function submit(values: CreateStaffValues) {
    const result = await createStaff(values);
    if (result.error) return result.error;
    toast.show({
      tone: 'success',
      message: `${result.member.fullName} added. Now set their working hours.`,
    });
    // Without working hours nobody can book them yet, so continue in the editor.
    void navigate(`${LIST}/${result.member.id}`, { replace: true });
    return null;
  }

  if (catalog.loading) return <LoadingState label="Loading services…" />;
  if (catalog.error) {
    return (
      <ErrorState
        title="Could not load services"
        message={catalog.error.message}
        onRetry={catalog.refresh}
      />
    );
  }

  return (
    <div className={styles.page}>
      <Link to={LIST} className={styles.back}>
        ← All staff
      </Link>
      <h1>New staff member</h1>
      <CreateStaffForm
        services={catalog.services.filter((service) => service.active)}
        onSubmit={submit}
        cancelTo={LIST}
      />
    </div>
  );
}
