#!/bin/sh
# Creates a private local CA (once) and an HTTPS certificate for this machine, so the dev server
# can be opened over HTTPS from this Mac and from a phone on the same Wi-Fi. Uses only openssl.
# Re-run whenever the Mac's Wi-Fi IP address changes. Nothing is added to any trust store.
set -eu

dir="certificates"
mkdir -p "$dir"
cd "$dir"

lan_ip="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true)"
local_name="$(scutil --get LocalHostName 2>/dev/null || hostname -s)"

if [ ! -f dev-ca.pem ] || [ ! -f dev-ca-key.pem ]; then
  cat > ca.cnf <<'EOF'
[req]
distinguished_name = dn
prompt = no
x509_extensions = ext
[dn]
CN = Dainik Khabari local development CA
[ext]
basicConstraints = critical, CA:TRUE, pathlen:0
keyUsage = critical, keyCertSign, cRLSign
subjectKeyIdentifier = hash
EOF
  openssl req -x509 -new -nodes -newkey rsa:2048 -sha256 -days 825 \
    -keyout dev-ca-key.pem -out dev-ca.pem -config ca.cnf 2>/dev/null
  rm ca.cnf
  chmod 600 dev-ca-key.pem
  echo "Created local CA: $dir/dev-ca.pem"
fi

{
  echo "[req]"
  echo "distinguished_name = dn"
  echo "prompt = no"
  echo "[dn]"
  echo "CN = localhost"
  echo "[ext]"
  echo "basicConstraints = critical, CA:FALSE"
  echo "keyUsage = critical, digitalSignature, keyEncipherment"
  echo "extendedKeyUsage = serverAuth"
  echo "subjectAltName = @alt"
  echo "[alt]"
  echo "DNS.1 = localhost"
  echo "DNS.2 = $local_name.local"
  echo "IP.1 = 127.0.0.1"
  echo "IP.2 = ::1"
  if [ -n "$lan_ip" ]; then echo "IP.3 = $lan_ip"; fi
} > leaf.cnf

openssl req -new -nodes -newkey rsa:2048 -sha256 -keyout localhost-key.pem -out localhost.csr \
  -config leaf.cnf 2>/dev/null
openssl x509 -req -in localhost.csr -CA dev-ca.pem -CAkey dev-ca-key.pem -CAcreateserial \
  -days 397 -sha256 -extfile leaf.cnf -extensions ext -out localhost.pem 2>/dev/null
rm -f leaf.cnf localhost.csr dev-ca.srl
chmod 600 localhost-key.pem

echo "Certificate valid for: localhost, $local_name.local, 127.0.0.1${lan_ip:+, $lan_ip}"
