package handlers

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"slices"
	"testing"
)

const (
	flagUserPresent  = 0x01
	flagUserVerified = 0x04
	flagAttested     = 0x40
)

// authenticator is a software passkey. It plays the browser too: it takes the
// server's options and returns the response to post.
type authenticator struct {
	origin string
	key    *ecdsa.PrivateKey
	id     []byte
	handle []byte
	count  uint32
}

func newAuthenticator(t *testing.T, origin string) *authenticator {
	t.Helper()
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	return &authenticator{origin: origin, key: key, id: []byte(rand.Text())}
}

func (a *authenticator) register(t *testing.T, options json.RawMessage) object {
	t.Helper()
	var opts struct {
		Challenge string
		RP        struct{ ID string }
		User      struct{ ID string }
	}
	unmarshal(t, options, &opts)
	handle, err := base64.RawURLEncoding.DecodeString(opts.User.ID)
	if err != nil {
		t.Fatal(err)
	}
	a.handle = handle
	point, err := a.key.PublicKey.Bytes()
	if err != nil {
		t.Fatal(err)
	}

	data := a.authData(opts.RP.ID, flagUserPresent|flagUserVerified|flagAttested)
	data = append(data, make([]byte, 16)...) // AAGUID
	data = append(data, 0, byte(len(a.id)))
	data = append(data, a.id...)
	// The public key in CBOR: {1: 2 (EC2), 3: -7 (ES256), -1: 1 (P-256), -2: x, -3: y}.
	data = append(data, 0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21, 0x58, 32)
	data = append(data, point[1:33]...)
	data = append(data, 0x22, 0x58, 32)
	data = append(data, point[33:]...)

	// {"fmt": "none", "attStmt": {}, "authData": data}
	attestation := []byte("\xa3\x63fmt\x64none\x67attStmt\xa0\x68authData\x58")
	attestation = append(append(attestation, byte(len(data))), data...)
	return a.response(object{
		"clientDataJSON":    b64(a.clientData(t, "webauthn.create", opts.Challenge)),
		"attestationObject": b64(attestation),
	})
}

func (a *authenticator) signIn(t *testing.T, options json.RawMessage) object {
	t.Helper()
	var opts struct{ Challenge, RPID string }
	unmarshal(t, options, &opts)
	a.count++
	authData := a.authData(opts.RPID, flagUserPresent|flagUserVerified)
	clientData := a.clientData(t, "webauthn.get", opts.Challenge)
	clientHash := sha256.Sum256(clientData)
	digest := sha256.Sum256(append(slices.Clone(authData), clientHash[:]...))
	signature, err := ecdsa.SignASN1(rand.Reader, a.key, digest[:])
	if err != nil {
		t.Fatal(err)
	}
	return a.response(object{
		"clientDataJSON": b64(clientData), "authenticatorData": b64(authData),
		"signature": b64(signature), "userHandle": b64(a.handle),
	})
}

func (a *authenticator) authData(rpID string, flags byte) []byte {
	hash := sha256.Sum256([]byte(rpID))
	return binary.BigEndian.AppendUint32(append(hash[:], flags), a.count)
}

func (a *authenticator) clientData(t *testing.T, kind, challenge string) []byte {
	t.Helper()
	data, err := json.Marshal(object{"type": kind, "challenge": challenge, "origin": a.origin, "crossOrigin": false})
	if err != nil {
		t.Fatal(err)
	}
	return data
}

func (a *authenticator) response(inner object) object {
	return object{
		"id": b64(a.id), "rawId": b64(a.id), "type": "public-key", "clientExtensionResults": object{}, "response": inner,
	}
}

func b64(data []byte) string {
	return base64.RawURLEncoding.EncodeToString(data)
}

func unmarshal(t *testing.T, data []byte, into any) {
	t.Helper()
	if err := json.Unmarshal(data, into); err != nil {
		t.Fatalf("decode %s: %v", data, err)
	}
}
