import { useEffect, useState } from "react";
import { supabase } from "../../../lib/supabaseClient";
import "./GestionSaisons.css";

function GestionSaisons() {
  const [saisons, setSaisons] = useState([]);
  const [chargement, setChargement] =
    useState(true);
  const [
    afficherFormulaire,
    setAfficherFormulaire,
  ] = useState(false);
  const [
    saisonEnModification,
    setSaisonEnModification,
  ] = useState(null);
  const [
    operationEnCours,
    setOperationEnCours,
  ] = useState(false);
  const [formulaire, setFormulaire] =
    useState({
      nom: "",
      dateDebut: "",
      dateFin: "",
      inscriptionsDebut: "",
      inscriptionsFin: "",
    });
  useEffect(() => {
    chargerSaisons();
  }, []);
  async function chargerSaisons() {
    setChargement(true);
    const { data, error } =
      await supabase
        .from("saisons")
        .select(`
  *,
cours (
  groupes (
    inscriptions (
      count
    )
  )
),
saisons_politiques (
    politique_version_id,
    politique_versions (
      version,
      politiques (
        type,
        titre,
        active
      )
    )
  )
`)
        .order("date_debut", {
          ascending: false,
        });
    if (error) {
      console.error(
        "Erreur lors du chargement des saisons :",
        error
      );
      setSaisons([]);
      setChargement(false);
      return;
    }
    setSaisons(data || []);
    setChargement(false);
  }
  function versDateHeureLocale(valeur) {
    if (!valeur) return "";
    const date = new Date(valeur);
    if (Number.isNaN(date.getTime())) return "";
    const decalage = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - decalage).toISOString().slice(0, 16);
  }

  function afficherDateHeure(valeur) {
    if (!valeur) return "—";
    const date = new Date(valeur);
    if (Number.isNaN(date.getTime())) return valeur;
    return date.toLocaleString("fr-CA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function modifierChamp(e) {
    const { name, value } = e.target;
    setFormulaire((ancien) => ({
      ...ancien,
      [name]: value,
    }));
  }
  function ouvrirFormulaire() {
    setSaisonEnModification(null);
    setFormulaire({
      nom: "",
      dateDebut: "",
      dateFin: "",
      inscriptionsDebut: "",
      inscriptionsFin: "",
    });
    setAfficherFormulaire(true);
  }
  function ouvrirModification(saison) {
    setSaisonEnModification(saison);
    setFormulaire({
      nom: saison.nom || "",
      dateDebut:
        saison.date_debut || "",
      dateFin:
        saison.date_fin || "",
      inscriptionsDebut:
        versDateHeureLocale(saison.inscriptions_debut),
      inscriptionsFin:
        versDateHeureLocale(saison.inscriptions_fin),
    });
    setAfficherFormulaire(true);
  }
  function fermerFormulaire() {
    if (operationEnCours) {
      return;
    }
    setAfficherFormulaire(false);
    setSaisonEnModification(null);
  }
  async function enregistrerSaison(e) {
  e.preventDefault();
  const nom = formulaire.nom.trim();
  if (
    !nom ||
    !formulaire.dateDebut ||
    !formulaire.dateFin
  ) {
    alert(
      "Veuillez remplir les champs obligatoires."
    );
    return;
  }
  if (
    formulaire.dateFin <
    formulaire.dateDebut
  ) {
    alert(
      "La date de fin doit être après la date de début."
    );
    return;
  }
  if (
    formulaire.inscriptionsDebut &&
    formulaire.inscriptionsFin &&
    formulaire.inscriptionsFin <
      formulaire.inscriptionsDebut
  ) {
    alert(
      "La fin des inscriptions doit être après leur date de début."
    );
    return;
  }
  setOperationEnCours(true);
  const donnees = {
    nom,
    date_debut:
      formulaire.dateDebut,
    date_fin:
      formulaire.dateFin,
    inscriptions_debut:
      formulaire.inscriptionsDebut
        ? new Date(formulaire.inscriptionsDebut).toISOString()
        : null,
    inscriptions_fin:
      formulaire.inscriptionsFin
        ? new Date(formulaire.inscriptionsFin).toISOString()
        : null,
  };
  const resultat = saisonEnModification
    ? await supabase
        .from("saisons")
        .update(donnees)
        .eq(
          "id",
          saisonEnModification.id
        )
    : await supabase
        .from("saisons")
        .insert({
          ...donnees,
          active: false,
        });
  setOperationEnCours(false);
  if (resultat.error) {
    console.error(
      "Erreur lors de l'enregistrement de la saison :",
      resultat.error
    );
    alert(
      `Impossible d'enregistrer la saison : ${resultat.error.message}`
    );
    return;
  }
  setAfficherFormulaire(false);
  setSaisonEnModification(null);
  await chargerSaisons();
}
async function actualiserContrats(saison) {
  const confirmation = window.confirm(
    `Actualiser les versions des contrats pour la saison ${saison.nom} ?`
  );

  if (!confirmation) {
    return;
  }

  setOperationEnCours(true);

  const { error } = await supabase.rpc(
    "actualiser_politiques_saison_admin",
    {
      p_saison_id: saison.id,
    }
  );

  setOperationEnCours(false);

  if (error) {
    console.error(error);
    alert(error.message);
    return;
  }

  await chargerSaisons();

  alert("Les versions des contrats ont été actualisées.");
}

  async function activerSaison(saison) {
    if (saison.active) {
      return;
    }
    const confirmation =
      window.confirm(
        `Activer la saison ${saison.nom} ?`
      );
    if (!confirmation) {
      return;
    }
    setOperationEnCours(true);
    const {
      error: erreurDesactivation,
    } = await supabase
      .from("saisons")
      .update({
        active: false,
      })
      .eq("active", true);
    if (erreurDesactivation) {
      setOperationEnCours(false);
      console.error(
        "Erreur lors de la désactivation de la saison active :",
        erreurDesactivation
      );
      alert(
        `Impossible de changer la saison active : ${erreurDesactivation.message}`
      );
      return;
    }
    const {
      error: erreurActivation,
    } = await supabase
      .from("saisons")
      .update({
        active: true,
      })
      .eq("id", saison.id);
    setOperationEnCours(false);
    if (erreurActivation) {
      console.error(
        "Erreur lors de l'activation de la saison :",
        erreurActivation
      );
      alert(
        `Impossible d'activer la saison : ${erreurActivation.message}`
      );
      return;
    }
    await chargerSaisons();
  }
  return (
    <section className="carte-administration">
      <div className="entete-carte-parent">
        <div>
          <h1>Saisons</h1>
          <p>
            Créer et gérer les saisons
            d'inscription.
          </p>
        </div>
        <button
          type="button"
          className="bouton bouton-principal"
          onClick={ouvrirFormulaire}
          disabled={operationEnCours}
        >
          + Nouvelle saison
        </button>
      </div>
      {chargement ? (
        <p>Chargement...</p>
      ) : saisons.length === 0 ? (
        <p>
          Aucune saison enregistrée.
        </p>
      ) : (
        <div className="liste-enfants">
          {saisons.map((saison) => (
            <article
              key={saison.id}
              className="fiche-enfant fiche-saison"
            >
              <div>
                <h3>
                  {saison.nom}
                </h3>
                <p>
                  Du{" "}
                  {saison.date_debut} au{" "}
                  {saison.date_fin}
                </p>
                {saison.inscriptions_debut && (
                  <p>
                    Inscriptions du{" "}
                    {afficherDateHeure(
                      saison.inscriptions_debut
                    )}{" "}
                    au{" "}
                    {afficherDateHeure(
                      saison.inscriptions_fin
                    )}
                  </p>
                )}
                <p>
                  Statut :{" "}
                  <strong>
                    {saison.active
                      ? "Active"
                      : "Inactive"}
                  </strong>
                </p>
              </div>
              <div className="actions-fiche">
                <button
                  type="button"
                  className="bouton bouton-secondaire"
                  onClick={() =>
                    ouvrirModification(
                      saison
                    )
                  }
                  disabled={
                    operationEnCours
                  }
                >
                  Modifier
                </button>
                {!saison.active && (
                  <button
                    type="button"
                    className="bouton bouton-principal"
                    onClick={() =>
                      activerSaison(
                        saison
                      )
                    }
                    disabled={
                      operationEnCours
                    }
                  >
                    Activer
                  </button>
                )}
              </div>
              <div className="saison-contrats">
  <h4>Contrats associés</h4>

  {[
    ["code_conduite", "Code de conduite"],
    ["intervention", "Politique d’intervention"],
    ["photos_videos", "Photos et vidéos"],
    ["remboursement", "Politique de remboursement"],
  ].map(([type, libelle]) => {
    const contrat = saison.saisons_politiques?.find(
      (item) =>
        item.politique_versions?.politiques?.type === type
    );

    return (
      <div className="saison-contrat-ligne" key={type}>
        <span>{libelle}</span>

        <strong>
          {contrat?.politique_versions?.version
            ? `v${contrat.politique_versions.version}`
            : "Non associé"}
        </strong>
      </div>
    );
  })}
  <button
  type="button"
  className="bouton bouton-secondaire saison-bouton-contrats"
  onClick={() => actualiserContrats(saison)}
  disabled={
    operationEnCours ||
    saison.cours?.some((cours) =>
      cours.groupes?.some(
        (groupe) =>
          (groupe.inscriptions?.[0]?.count ?? 0) > 0
      )
    )
  }
>
  Actualiser les versions
</button>
{saison.cours?.some((cours) =>
  cours.groupes?.some(
    (groupe) =>
      (groupe.inscriptions?.[0]?.count ?? 0) > 0
  )
) && (
  <p className="saison-contrats-verrouilles">
    Versions verrouillées : inscriptions existantes.
  </p>
)}
</div>
            </article>
          ))}
        </div>
      )}
      {afficherFormulaire && (
        <div
          className="fond-modale"
          onMouseDown={
            fermerFormulaire
          }
        >
          <section
            className="modale-creation-compte"
            onMouseDown={(e) =>
              e.stopPropagation()
            }
          >
            <div className="entete-modale">
              <h2>
                {saisonEnModification
                  ? "Modifier la saison"
                  : "Nouvelle saison"}
              </h2>
              <button
                type="button"
                className="bouton-fermer-modale"
                onClick={
                  fermerFormulaire
                }
                disabled={
                  operationEnCours
                }
              >
                ×
              </button>
            </div>
            <form
              className="formulaire-creation-compte"
              onSubmit={
                enregistrerSaison
              }
            >
              <div className="champ-formulaire">
                <label htmlFor="saison-nom">
                  Nom
                </label>
                <input
                  id="saison-nom"
                  name="nom"
                  type="text"
                  value={
                    formulaire.nom
                  }
                  onChange={
                    modifierChamp
                  }
                  placeholder="2026-2027"
                  required
                />
              </div>
              <div className="ligne-formulaire">
                <div className="champ-formulaire">
                  <label htmlFor="date-debut">
                    Date de début
                  </label>
                  <input
                    id="date-debut"
                    name="dateDebut"
                    type="date"
                    value={
                      formulaire.dateDebut
                    }
                    onChange={
                      modifierChamp
                    }
                    required
                  />
                </div>
                <div className="champ-formulaire">
                  <label htmlFor="date-fin">
                    Date de fin
                  </label>
                  <input
                    id="date-fin"
                    name="dateFin"
                    type="date"
                    value={
                      formulaire.dateFin
                    }
                    onChange={
                      modifierChamp
                    }
                    required
                  />
                </div>
              </div>
              <div className="ligne-formulaire">
                <div className="champ-formulaire">
                  <label htmlFor="inscriptions-debut">
                    Début des inscriptions
                  </label>
                  <input
                    id="inscriptions-debut"
                    name="inscriptionsDebut"
                    type="datetime-local"
                    value={
                      formulaire.inscriptionsDebut
                    }
                    onChange={
                      modifierChamp
                    }
                  />
                </div>
                <div className="champ-formulaire">
                  <label htmlFor="inscriptions-fin">
                    Fin des inscriptions
                  </label>
                  <input
                    id="inscriptions-fin"
                    name="inscriptionsFin"
                    type="datetime-local"
                    value={
                      formulaire.inscriptionsFin
                    }
                    onChange={
                      modifierChamp
                    }
                  />
                </div>
              </div>
              <div className="actions-modale">
                <button
                  type="button"
                  className="bouton bouton-secondaire"
                  onClick={
                    fermerFormulaire
                  }
                  disabled={
                    operationEnCours
                  }
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="bouton bouton-principal"
                  disabled={
                    operationEnCours
                  }
                >
                  {operationEnCours
                    ? "Enregistrement..."
                    : saisonEnModification
                      ? "Enregistrer"
                      : "Créer la saison"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}
export default GestionSaisons;