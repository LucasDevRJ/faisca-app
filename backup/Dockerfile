# Cópia de segurança do banco (DEC-075). O pg_dump precisa ser da mesma versão do Postgres do
# Railway (18) ou mais nova.
# Imagem fixada pelo digest: uma troca no registro não muda o que roda com leitura no banco todo.
FROM postgres:19-alpine@sha256:cac45fb483caee3668946088a1c0532db89d5285c28dbfeac889b4068296e06f

RUN apk add --no-cache age curl

WORKDIR /app
COPY backup.sh age-recipient.txt ./
RUN chmod +x backup.sh

USER postgres
ENTRYPOINT ["/app/backup.sh"]
