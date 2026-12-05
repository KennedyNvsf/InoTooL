# Team

The Team page (Figma TL-03 `56:801`) and deactivation (TL-13 `175:5128`), ticket #29. It meets
the M2 exit criterion: a Team Lead adds a técnico, who can then sign in on a phone. Only Team
Leads manage the team (brief §3).

## Who can do what

The database decides, never the UI alone:

| Action                           | How it is enforced                                                                                              |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| See everyone                     | RLS: `profiles_select_team_lead`, `sector_access_select_team_lead`                                              |
| Add a person                     | `team_create_profile`: refuses anyone but an active Team Lead (`42501`)                                         |
| Change name and role             | `team_update_person`: Team Lead only; a Team Lead can't change their own role                                   |
| Grant or remove sector access    | RLS: `sector_access_write_team_lead`                                                                            |
| Deactivate or reactivate (TL-13) | `team_set_active`: Team Lead only, not themselves; deactivating revokes every session and deletes Auth sessions |

pgTAP: `supabase/tests/database/090_team_management.test.sql` runs each one as a técnico, a
Consulta and a Team Lead. Técnicos and Consulta users who open `/team` see «Só o Team Lead gere a
equipa».

## Adding a person

```
«Adicionar pessoa» (panel) ─► addPersonAction
   1. caller is a Team Lead?                         (getCurrentPerson; saves useless work)
   2. Auth admin: createUser(email, confirmed)        the sign-in user
   3. rpc team_create_profile as the Team Lead        checks again; hashes the work ID, keeps last 4,
                                                      records created_by
      └─ refused? delete the sign-in user again       nobody can sign in without a profile
   4. sector access (técnicos)                        RLS insert as the Team Lead
```

The new person signs in with their company email and work ID and goes through first access
(AC-05/AC-06, #27). Emails must be unique; a duplicate shows «Já existe uma pessoa com este
email».

## Deactivating (TL-13)

«Desativar acesso» opens the destructive confirmation (focus starts on «Cancelar»). Confirming
calls `team_set_active(id, false)`:

- `profiles.is_active = false`: `verify_sign_in` answers «Esta conta foi desativada»;
- every app session revoked with `deactivated`, and the Auth sessions deleted, so every device
  is signed out on its next request (proxy check, #26);
- their logs keep their name.

Deactivated people move to the «Desativados» filter, where «Reativar acesso» restores access.

## The page

- **URL state:** `?filter=tecnico|team_lead|consulta|no-access|inactive` and
  `?person=<id>|new`, so a reload or a link keeps the view.
- **Panel:** `PagePanel` (`features/shell/right-panel.tsx`) gives a page its own panel with the
  right panel's layout: docked from 1440 px, floating at 1280–1439, a sheet below. It renders into
  the `page-panel-slot` in the app layout.
- **Phones:** rows become cards (person, role, access).
- **Preview:** `/dev/team` (`?person=p3`, `?person=new`) renders the view with demo people for
  the harness and screenshots; 404 in deployed builds.

## Tests

- **Unit:** `features/team/types.test.ts` (filters).
- **pgTAP:** `090_team_management.test.sql`.
- **End to end:** `e2e/team.spec.ts`: the seed's Team Lead adds a técnico with Laminadores
  access; the técnico signs in on a Pixel 7 and lands on first access; deactivation signs them
  out at once and sign-in says the account is deactivated.
