# Vetor conhecido independente do Node: HKDF-SHA256 + AES-256-GCM feitos com a biblioteca
# `cryptography` (Python). Serve para o teste do CriptografiaService provar que a derivacao e o
# formato v1 nao mudaram. A chave mestra abaixo e um VALOR PUBLICO DE TESTE (SEGREDOS_CONHECIDOS
# em src/comum/segredos-conhecidos.ts), nunca uma chave real.
#
# Uso: python3 scripts/vetor-conhecido.py  (de backend/)
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF

MASTER_HEX = "0123456789abcdef" * 4  # teste publico, so passa com PRAXIS_RH_PERMITE_SEGREDO_DE_TESTE=1
ESCRITORIO_ID = "6f1c2a9e-3b4d-4e5f-8a7b-9c0d1e2f3a4b"
KID = "k1"
IV = bytes(range(12))  # 00 01 .. 0b, fixo so para o vetor
TEXTO = "José da Conceição"
AAD = "Pessoa|nome|pes-1|" + ESCRITORIO_ID


def b64url(b: bytes) -> str:
    import base64

    return base64.urlsafe_b64encode(b).rstrip(b"=").decode("ascii")


def derivar(master: bytes, escritorio_id: str) -> bytes:
    # salt vazio (b''), info com o rotulo congelado do HKDF.
    info = f"praxis-rh|escritorio|{escritorio_id}".encode("utf-8")
    return HKDF(algorithm=hashes.SHA256(), length=32, salt=b"", info=info).derive(master)


master = bytes.fromhex(MASTER_HEX)
chave = derivar(master, ESCRITORIO_ID)
# AAD do GCM = 'v1.<kid>|' + aad
aad_gcm = f"v1.{KID}|{AAD}".encode("utf-8")
ct_e_tag = AESGCM(chave).encrypt(IV, TEXTO.encode("utf-8"), aad_gcm)
ct, tag = ct_e_tag[:-16], ct_e_tag[-16:]
valor = f"v1.{KID}.{b64url(IV)}.{b64url(tag)}.{b64url(ct)}"

# Confere o roundtrip no proprio Python antes de imprimir.
assert AESGCM(chave).decrypt(IV, ct_e_tag, aad_gcm).decode("utf-8") == TEXTO

print("MASTER_HEX =", MASTER_HEX)
print("ESCRITORIO_ID =", ESCRITORIO_ID)
print("AAD =", AAD)
print("CHAVE_DERIVADA_HEX =", chave.hex())
print("VALOR =", valor)
