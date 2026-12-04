import {
  useEffect,
  useMemo,
  useState,
} from "react";

import { supabase } from "../../../lib/supabaseClient";

import "./GestionFinance.css";

const LIBELLES_PAIEMENT = {
  a_recevoir: "À recevoir",
  recu: "Reçu",
  rembourse: "Remboursé",
};

function GestionFinance() {
  const [saisons, setSaisons] =
  useState([]);
const [saisonActive, setSaisonActive] =
  useState(null);
  const [transactions, setTransactions] =
    useState([]);
  const [chargement, setChargement] =
    useState(true);
  const [erreur, setErreur] = useState("");
  const [filtreStatut, setFiltreStatut] =
    useState("tous");
  const [recherche, setRecherche] =
    useState("");

  useEffect(() => {
    chargerFinance();
  }, []);

  async function chargerFinance(saisonId = null) {
    setChargement(true);
    setErreur("");

    const {
  data: listeSaisons,
  error: erreurSaison,
} = await supabase
  .from("saisons")
  .select(`
    id,
    nom,
    date_debut,
    date_fin,
    active
  `)
  .order("date_debut", { ascending: false });

const saison =
  (listeSaisons ?? []).find(
    (item) => item.id === saisonId
  ) ??
  (listeSaisons ?? []).find(
    (item) => item.active
  ) ??
  listeSaisons?.[0] ??
  null;

setSaisons(listeSaisons ?? []);

    if (erreurSaison) {
      console.error(erreurSaison);
      setErreur(
        "Impossible de charger la saison active."
      );
      setChargement(false);
      return;
    }

    if (!saison) {
      setSaisonActive(null);
      setTransactions([]);
      setChargement(false);
      return;
    }

    setSaisonActive(saison);

    const {
      data: cours,
      error: erreurCours,
    } = await supabase
      .from("cours")
      .select(`
        id,
        nom
      `)
      .eq("saison_id", saison.id);

    if (erreurCours) {
      console.error(erreurCours);
      setErreur(
        "Impossible de charger les cours."
      );
      setChargement(false);
      return;
    }

    const idsCours = (cours ?? []).map(
      (coursItem) => coursItem.id
    );

    if (idsCours.length === 0) {
      setTransactions([]);
      setChargement(false);
      return;
    }

    const {
      data: groupes,
      error: erreurGroupes,
    } = await supabase
      .from("groupes")
      .select(`
        id,
        nom,
        cours_id
      `)
      .in("cours_id", idsCours);

    if (erreurGroupes) {
      console.error(erreurGroupes);
      setErreur(
        "Impossible de charger les groupes."
      );
      setChargement(false);
      return;
    }

    const idsGroupes = (groupes ?? []).map(
      (groupe) => groupe.id
    );

    if (idsGroupes.length === 0) {
      setTransactions([]);
      setChargement(false);
      return;
    }

    const {
      data: inscriptions,
      error: erreurInscriptions,
    } = await supabase
      .from("inscriptions")
      .select(`
        id,
        groupe_id,
        prix_facture,
        statut,
        montant_rembourse,
        date_remboursement,
        date_inscription,
        enfants (
          id,
          prenom,
          nom
        ),
        paiements (
          id,
          statut,
          montant,
          reference,
          date_facturation,
          date_paiement,
          date_remboursement,
          montant_rembourse
        )
      `)
      .in("groupe_id", idsGroupes);

    if (erreurInscriptions) {
      console.error(erreurInscriptions);
      setErreur(
        "Impossible de charger les données financières."
      );
      setChargement(false);
      return;
    }

    const coursParId = new Map(
      (cours ?? []).map((coursItem) => [
        coursItem.id,
        coursItem,
      ])
    );

    const groupesParId = new Map(
      (groupes ?? []).map((groupe) => [
        groupe.id,
        groupe,
      ])
    );

    const lignes = [];

    for (const inscription of inscriptions ?? []) {
      const groupe = groupesParId.get(
        inscription.groupe_id
      );

      const coursItem = groupe
        ? coursParId.get(groupe.cours_id)
        : null;

      const paiements = Array.isArray(
        inscription.paiements
      )
        ? inscription.paiements
        : inscription.paiements
        ? [inscription.paiements]
        : [];

      for (const paiement of paiements) {
        lignes.push({
          ...paiement,
          inscriptionId: inscription.id,
          statutInscription:
            inscription.statut,
          prixFacture:
            inscription.prix_facture,
          montantRembourseInscription:
            inscription.montant_rembourse,
          dateRemboursementInscription:
            inscription.date_remboursement,
          enfant: inscription.enfants,
          groupe,
          cours: coursItem,
        });
      }
    }

    lignes.sort((a, b) => {
      const dateA =
        a.date_paiement ??
        a.date_facturation ??
        "";
      const dateB =
        b.date_paiement ??
        b.date_facturation ??
        "";

      return (
        new Date(dateB).getTime() -
        new Date(dateA).getTime()
      );
    });

    setTransactions(lignes);
    setChargement(false);
  }

  const statistiques = useMemo(() => {
    let aRecevoir = 0;
    let encaisse = 0;
    let rembourse = 0;

  const inscriptionsComptabilisees = new Set();

    for (const transaction of transactions) {
      const montant = Number(
        transaction.montant ?? 0
      );
      const montantRembourse = Number(
        transaction.montantRembourseInscription ?? 0
      );

      if (
        transaction.statut === "a_recevoir" &&
        transaction.statutInscription !== "annulee"
      ) {
        aRecevoir += montant;
      }

      if (
        transaction.statut === "recu" ||
        transaction.statut === "rembourse"
      ) {
        encaisse += montant;
      }

      if (
  !inscriptionsComptabilisees.has(
    transaction.inscriptionId
  )
) {
  rembourse += montantRembourse;

  inscriptionsComptabilisees.add(
    transaction.inscriptionId
  );
}
    }

    return {
      aRecevoir,
      encaisse,
      rembourse,
      net: encaisse - rembourse,
    };
  }, [transactions]);

  const transactionsFiltrees = useMemo(() => {
    const texte = recherche
      .trim()
      .toLowerCase();

    return transactions.filter(
      (transaction) => {
        if (filtreStatut !== "tous") {
  const statutFinance =
    obtenirStatutFinance(transaction).libelle;

  const correspond =
    (filtreStatut === "a_recevoir" &&
      statutFinance === "À recevoir") ||
    (filtreStatut === "recu" &&
      statutFinance === "Reçu") ||
    (filtreStatut === "rembourse" &&
      statutFinance === "Remboursé") ||
    (filtreStatut === "a_rembourser" &&
      statutFinance === "À rembourser") ||
    (filtreStatut === "annule" &&
      statutFinance === "Annulé");

  if (!correspond) {
    return false;
  }
}

        if (!texte) {
          return true;
        }

        const nomEnfant =
          `${transaction.enfant?.prenom ?? ""} ${
            transaction.enfant?.nom ?? ""
          }`.toLowerCase();

        const nomCours = (
          transaction.cours?.nom ?? ""
        ).toLowerCase();

        const nomGroupe = (
          transaction.groupe?.nom ?? ""
        ).toLowerCase();

        const reference = (
          transaction.reference ?? ""
        ).toLowerCase();

        return (
          nomEnfant.includes(texte) ||
          nomCours.includes(texte) ||
          nomGroupe.includes(texte) ||
          reference.includes(texte)
        );
      }
    );
  }, [
    transactions,
    filtreStatut,
    recherche,
  ]);

function obtenirStatutFinance(transaction) {
  if (transaction.statutInscription !== "annulee") {
    return {
      libelle:
        LIBELLES_PAIEMENT[transaction.statut] ??
        transaction.statut,
      classe: `paiement-${transaction.statut}`,
    };
  }

  const montant = Number(transaction.montant ?? 0);
  const montantRembourse = Number(
    transaction.montantRembourseInscription ?? 0
  );

  if (transaction.statut === "a_recevoir") {
    return {
      libelle: "Annulé",
      classe: "paiement-annule",
    };
  }

  if (
    transaction.statut === "recu" &&
    montantRembourse < montant
  ) {
    return {
      libelle: "À rembourser",
      classe: "paiement-a-rembourser",
    };
  }

  return {
    libelle: "Remboursé",
    classe: "paiement-rembourse",
  };
}

  function formaterMontant(montant) {
    return new Intl.NumberFormat(
      "fr-CA",
      {
        style: "currency",
        currency: "CAD",
      }
    ).format(Number(montant ?? 0));
  }

  function formaterDate(date) {
    if (!date) {
      return "—";
    }

    return new Intl.DateTimeFormat(
      "fr-CA",
      {
        year: "numeric",
        month: "short",
        day: "numeric",
      }
    ).format(new Date(date));
  }

  return (
    <section className="gestion-finance">
      <div className="gestion-finance-entete">
        <div>
          <p className="gestion-finance-sur-titre">
            Finance
          </p>
          <h1>Vue financière</h1>
          <select
  value={saisonActive?.id ?? ""}
  onChange={(event) =>
    chargerFinance(event.target.value)
  }
  disabled={chargement || saisons.length === 0}
>
  {saisons.length === 0 && (
    <option value="">
      Aucune saison disponible
    </option>
  )}

  {saisons.map((saison) => (
    <option
      key={saison.id}
      value={saison.id}
    >
      {saison.nom}
      {saison.active ? " (Active)" : ""}
    </option>
  ))}
</select>
        </div>

        <button
          type="button"
          className="admin-bouton admin-bouton-secondaire"
          onClick={() => chargerFinance(saisonActive?.id ?? null)}
          disabled={chargement}
        >
          {chargement
            ? "Chargement..."
            : "Actualiser"}
        </button>
      </div>

      {erreur && (
        <div className="gestion-finance-erreur">
          {erreur}
        </div>
      )}

      {!chargement && !saisonActive && (
        <div className="gestion-finance-vide">
          <h2>Aucune saison active</h2>
          <p>
            Activez une saison pour consulter
            les données financières.
          </p>
        </div>
      )}

      {saisonActive && (
        <>
          <div className="gestion-finance-stats">
            <div className="gestion-finance-stat">
              <span>À recevoir</span>
              <strong>
                {formaterMontant(
                  statistiques.aRecevoir
                )}
              </strong>
            </div>

            <div className="gestion-finance-stat">
              <span>Encaissé</span>
              <strong>
                {formaterMontant(
                  statistiques.encaisse
                )}
              </strong>
            </div>

            <div className="gestion-finance-stat">
              <span>Remboursé</span>
              <strong>
                {formaterMontant(
                  statistiques.rembourse
                )}
              </strong>
            </div>

            <div className="gestion-finance-stat gestion-finance-stat-net">
              <span>Revenu net</span>
              <strong>
                {formaterMontant(
                  statistiques.net
                )}
              </strong>
            </div>
          </div>

          <div className="gestion-finance-outils">
            <input
              type="search"
              value={recherche}
              placeholder="Rechercher un enfant, cours, groupe ou référence..."
              onChange={(event) =>
                setRecherche(
                  event.target.value
                )
              }
            />

            <select
              value={filtreStatut}
              onChange={(event) =>
                setFiltreStatut(
                  event.target.value
                )
              }
            >
              <option value="tous">
                Tous les paiements
              </option>
              <option value="a_recevoir">
                À recevoir
              </option>
              <option value="recu">
                Reçus
              </option>
              <option value="rembourse">
                Remboursés
              </option>
              <option value="a_rembourser">
  À rembourser
</option>
<option value="annule">
  Annulés
</option>
            </select>
          </div>

          {chargement ? (
            <div className="gestion-finance-vide">
              Chargement...
            </div>
          ) : transactionsFiltrees.length ===
            0 ? (
            <div className="gestion-finance-vide">
              <h2>
                Aucune transaction
              </h2>
              <p>
                Aucune transaction ne
                correspond aux critères.
              </p>
            </div>
          ) : (
            <div className="gestion-finance-table-conteneur">
              <table className="gestion-finance-table">
                <thead>
                  <tr>
                    <th>Enfant</th>
                    <th>Cours</th>
                    <th>Groupe</th>
                    <th>Montant</th>
                    <th>Statut</th>
                    <th>Référence</th>
                    <th>Paiement</th>
                    <th>Remboursement</th>
                  </tr>
                </thead>

                <tbody>
                  {transactionsFiltrees.map(
                    (transaction) => (
                      <tr
                        key={
                          transaction.id
                        }
                      >
                        <td>
                          <strong>
                            {
                              transaction
                                .enfant
                                ?.prenom
                            }{" "}
                            {
                              transaction
                                .enfant
                                ?.nom
                            }
                          </strong>
                        </td>

                        <td>
                          {transaction.cours
                            ?.nom ?? "—"}
                        </td>

                        <td>
                          {transaction.groupe
                            ?.nom ?? "—"}
                        </td>

                        <td>
                          {formaterMontant(
                            transaction.montant
                          )}
                        </td>

                        <td>
                          <span
  className={`gestion-finance-statut ${
    obtenirStatutFinance(transaction).classe
  }`}
>
  {obtenirStatutFinance(transaction).libelle}
</span>
                        </td>

                        <td>
                          {transaction.reference ??
                            "—"}
                        </td>

                        <td>
                          {formaterDate(
                            transaction.date_paiement
                          )}
                        </td>

                        <td>
                          {Number(
                            transaction.montant_rembourse ??
                              0
                          ) > 0 ? (
                            <div className="gestion-finance-remboursement">
                              <strong>
                                {formaterMontant(
                                  transaction.montant_rembourse
                                )}
                              </strong>
                              <small>
                                {formaterDate(
                                  transaction.date_remboursement
                                )}
                              </small>
                            </div>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    )
                  )}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export default GestionFinance;
