import { Link, useNavigate, useParams } from 'react-router';
import { EmptyState, ErrorState, LoadingState } from '../../../components/PageState';
import { useToast } from '../../../components/toast/toastContext';
import { ServiceForm } from '../components/ServiceForm';
import { useAdminService } from '../hooks/useAdminService';
import { useSaveService } from '../hooks/useServiceMutations';
import type { ServiceValues } from '../schemas';
import styles from './AdminPages.module.css';

const LIST = '/admin/services';

/** Creates a service (/admin/services/new) or edits one (/admin/services/:id). */
export function ServiceEditorPage() {
  const { id = null } = useParams();
  const { service, loading, error, retry } = useAdminService(id);
  const { saveService } = useSaveService();
  const toast = useToast();
  const navigate = useNavigate();

  async function submit(values: ServiceValues) {
    const result = await saveService(id, values);
    if (result.error) return result.error;
    toast.show({
      tone: 'success',
      message: id ? `${result.service.name} saved.` : `${result.service.name} created.`,
    });
    void navigate(LIST);
    return null;
  }

  const back = (
    <Link to={LIST} className={styles.back}>
      ← All services
    </Link>
  );

  if (loading) return <LoadingState label="Loading the service…" />;
  if (error && error.code !== 'NOT_FOUND') {
    return (
      <ErrorState title="Could not load the service" message={error.message} onRetry={retry} />
    );
  }
  if (id && !service) {
    return (
      <EmptyState title="Service not found" message="It may have been removed." action={back} />
    );
  }

  return (
    <div className={styles.page}>
      {back}
      <h1>{service ? `Edit ${service.name}` : 'New service'}</h1>
      <ServiceForm key={service?.id ?? 'new'} service={service} onSubmit={submit} cancelTo={LIST} />
    </div>
  );
}
