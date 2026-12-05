ALTER TABLE "Community" ADD COLUMN "therapistAvatarKey" VARCHAR(24);
ALTER TABLE "CommunityMembership" ADD COLUMN "avatarKey" VARCHAR(24);

-- A figura pode estar ausente ou corresponder a uma combinação do catálogo (DEC-161).
ALTER TABLE "Community" ADD CONSTRAINT "Community_therapistAvatarKey_check" CHECK (
  "therapistAvatarKey" IS NULL OR "therapistAvatarKey" ~ '^(faiscas|folha|broto|flor|bosque|montanha|sol|lua|nuvem|passaro|peixe|concha):(salvia|lavanda|oceano|areia|pessego|ambar)$'
);
ALTER TABLE "CommunityMembership" ADD CONSTRAINT "CommunityMembership_avatarKey_check" CHECK (
  "avatarKey" IS NULL OR "avatarKey" ~ '^(faiscas|folha|broto|flor|bosque|montanha|sol|lua|nuvem|passaro|peixe|concha):(salvia|lavanda|oceano|areia|pessego|ambar)$'
);
