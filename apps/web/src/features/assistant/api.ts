import { graphql } from '../../gql';

// urql's document cache treats a mutation result as a change to every type in it, so each ask
// also refetches active queries holding StaffRef or BookingServiceRef (e.g. My bookings). The
// refs are kept because the answer shows names; asks are rare enough for that to be cheap.
export const AskAssistantMutation = graphql(`
  mutation AskAssistant($message: String!, $timeZone: String) {
    askAssistant(message: $message, timeZone: $timeZone) {
      interpretedBy
      interpretation {
        service {
          id
          name
        }
        staff {
          id
          fullName
        }
        date
        earliest
        latest
      }
      message
      suggestions {
        serviceId
        staff {
          id
          fullName
        }
        start
        end
      }
    }
  }
`);
