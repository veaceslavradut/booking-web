import { graphql } from '../../gql';

/** Admin lists load one page this size: enough for a salon, and the BFF's maximum. */
export const ADMIN_LIST_SIZE = 100;

export const AdminServiceFields = graphql(`
  fragment AdminServiceFields on Service {
    id
    name
    description
    durationMinutes
    price
    active
  }
`);

export const AdminServicesQuery = graphql(`
  query AdminServices($size: Int!) {
    services(includeInactive: true, size: $size) {
      items {
        ...AdminServiceFields
      }
      pageInfo {
        totalElements
      }
    }
  }
`);

export const AdminServiceQuery = graphql(`
  query AdminService($id: ID!) {
    service(id: $id) {
      ...AdminServiceFields
    }
  }
`);

export const CreateServiceMutation = graphql(`
  mutation CreateService($input: ServiceInput!) {
    createService(input: $input) {
      ...AdminServiceFields
    }
  }
`);

export const UpdateServiceMutation = graphql(`
  mutation UpdateService($id: ID!, $input: ServiceInput!) {
    updateService(id: $id, input: $input) {
      ...AdminServiceFields
    }
  }
`);

export const DeactivateServiceMutation = graphql(`
  mutation DeactivateService($id: ID!) {
    deactivateService(id: $id)
  }
`);

export const AdminStaffFields = graphql(`
  fragment AdminStaffFields on Staff {
    id
    fullName
    active
    services {
      id
      name
    }
    workingHours {
      dayOfWeek
      startTime
      endTime
    }
  }
`);

export const AdminStaffListQuery = graphql(`
  query AdminStaffList($size: Int!) {
    staff(includeInactive: true, size: $size) {
      items {
        ...AdminStaffFields
      }
      pageInfo {
        totalElements
      }
    }
  }
`);

export const AdminStaffMemberQuery = graphql(`
  query AdminStaffMember($id: ID!) {
    staffMember(id: $id) {
      ...AdminStaffFields
    }
  }
`);

export const CreateStaffMutation = graphql(`
  mutation CreateStaff($input: CreateStaffInput!) {
    createStaff(input: $input) {
      ...AdminStaffFields
    }
  }
`);

export const UpdateStaffMutation = graphql(`
  mutation UpdateStaff($id: ID!, $input: UpdateStaffInput!) {
    updateStaff(id: $id, input: $input) {
      ...AdminStaffFields
    }
  }
`);

export const DeactivateStaffMutation = graphql(`
  mutation DeactivateStaff($id: ID!) {
    deactivateStaff(id: $id)
  }
`);

export const ReplaceWorkingHoursMutation = graphql(`
  mutation ReplaceWorkingHours($staffId: ID!, $days: [WorkingHoursInput!]!) {
    replaceWorkingHours(staffId: $staffId, days: $days) {
      ...AdminStaffFields
    }
  }
`);
