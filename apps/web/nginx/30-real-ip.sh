#!/bin/sh
# Runs from the nginx image's entrypoint. When a load balancer or TLS terminator sits in front of
# this container, set TRUSTED_PROXY_CIDRS (comma-separated) to its address range: nginx then takes
# the client IP from X-Forwarded-For, and the BFF (TRUST_PROXY=true) sees the real browser IP
# instead of the balancer's. Without it, nginx's peer address is treated as the client.
set -eu

conf=/etc/nginx/conf.d/real-ip.conf
rm -f "$conf"
[ -n "${TRUSTED_PROXY_CIDRS:-}" ] || exit 0

for cidr in $(printf '%s' "$TRUSTED_PROXY_CIDRS" | tr ',' ' '); do
  printf 'set_real_ip_from %s;\n' "$cidr" >> "$conf"
done
printf 'real_ip_header X-Forwarded-For;\nreal_ip_recursive on;\n' >> "$conf"
echo "$0: trusting X-Forwarded-For from $TRUSTED_PROXY_CIDRS"
