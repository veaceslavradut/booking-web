import { graphql } from '../../gql';

export const ServicesQuery = graphql(`
  query Services($page: Int! = 0, $size: Int! = 50) {
    services(page: $page, size: $size) {
      items {
        id
        name
        description
        durationMinutes
        price
      }
      pageInfo {
        totalElements
      }
    }
  }
`);
