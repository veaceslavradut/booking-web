import { graphql } from '../../gql';

export const StaffScheduleQuery = graphql(`
  query StaffSchedule($from: LocalDate!, $to: LocalDate!) {
    myStaffSchedule(from: $from, to: $to) {
      id
      status
      start
      end
      service {
        id
        name
      }
      customer {
        id
        fullName
      }
    }
  }
`);
