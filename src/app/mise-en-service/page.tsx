import Link from "next/link";
import { Panel, Shell } from "@/components/shell";
import { requireUser } from "@/lib/auth";
import { cloudinaryConfigured } from "@/lib/cloudinary";
import { configuredNetworks, httpsReadiness, redirectUri } from "@/lib/connectors";
import { getDb } from "@/lib/db";
import { ollamaReady } from "@/lib/ollama";

export default async function SetupGuidePage() {
  const user = await requireUser();
  const configured = configuredNetworks();
  const clients = getDb().prepare("SELECT COUNT(*) AS count FROM clients").get() as { count: number };
  const connected = getDb()
    .prepare("SELECT COUNT(*) AS count FROM social_accounts WHERE status = 'connecte'")
    .get() as { count: number };
  const ollama = await ollamaReady();
  const https = httpsReadiness();
  const cloudinaryReady = cloudinaryConfigured();

  const steps = [
    {
      title: "Ouvrir Pubnevo",
      done: true,
      detail: "Le tableau de bord local répond sur http://127.0.0.1:3000.",
    },
    {
      title: "Créer les espaces clients",
      done: clients.count > 0,
      detail:
        clients.count > 0
          ? `${clients.count} espace(s) client existent déjà.`
          : "Créez un premier client pour séparer les fiches, les brouillons et les validations.",
    },
    {
      title: "Garder Ollama actif",
      done: ollama,
      detail: ollama
        ? "Ollama répond. Les agents de stratégie et de création peuvent rédiger en local."
        : "Ollama ne répond pas. Relancez Ollama, puis rechargez cette page.",
    },
    {
      title: "Configurer Cloudinary",
      done: cloudinaryReady,
      detail: cloudinaryReady
        ? "Les identifiants Cloudinary sont présents. L'original sera envoyé à la validation, sans transformation."
        : "Créez un compte gratuit sur cloudinary.com, puis collez cloud name, API key et API secret dans .env.local. Voir docs/cloudinary.md.",
    },
    {
      title: "Enregistrer une application Meta",
      done: configured.has("facebook"),
      detail: configured.has("facebook")
        ? "L'application Facebook / Instagram est enregistrée dans Pubnevo."
        : `Créez l'application sur developers.facebook.com, puis collez l'identifiant et le secret dans Connecteurs. URI de retour : ${redirectUri("facebook")}`,
    },
    {
      title: "Connecter un premier réseau",
      done: connected.count > 0,
      detail:
        connected.count > 0
          ? `${connected.count} compte(s) connecté(s) après confirmation de l'API.`
          : "Ouvrez un client, puis cliquez Connecter. Pubnevo n'envoie rien tant que l'autorisation OAuth n'a pas réussi.",
    },
  ];

  return (
    <Shell user={user}>
      <h1 className="page-title mb-3">Mise en service</h1>
      <p className="mb-6 max-w-3xl text-sm text-[var(--muted)]">
        Pubnevo sert déjà à gérer les clients, préparer les contenus et bloquer tout envoi non autorisé. La publication
        réelle commence seulement après une application développeur et une connexion confirmée.
      </p>
      <Panel title="Parcours">
        <ol className="space-y-4">
          {steps.map((step, index) => (
            <li key={step.title} className="border-b border-[var(--line)] pb-4">
              <p className="font-medium">
                {index + 1}. {step.title} · {step.done ? "fait" : "à faire"}
              </p>
              <p className="mt-1 text-sm text-[var(--muted)]">{step.detail}</p>
            </li>
          ))}
        </ol>
      </Panel>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Panel title="Utiliser Pubnevo maintenant">
          <ul className="space-y-2 text-sm">
            <li>
              <Link href="/clients">Ouvrir les clients</Link>
            </li>
            <li>
              <Link href="/validations">Valider les contenus</Link>
            </li>
            <li>
              <Link href="/calendrier">Voir le calendrier</Link>
            </li>
            <li>
              <Link href="/agents">Suivre les agents</Link>
            </li>
          </ul>
        </Panel>
        <Panel title="Adresse HTTPS">
          <p className="text-sm">
            Pubnevo répond ici : {https.base}. {https.secure ? "Cette adresse est en HTTPS." : "Cette adresse est en HTTP, sur cette machine seulement."}
          </p>
          <ul className="mt-3 space-y-2 text-sm text-[var(--muted)]">
            <li>Facebook peut recevoir un texte, une photo ou une vidéo via l&apos;URL HTTPS Cloudinary, après connexion Meta. L&apos;URI de retour est {https.facebookRedirect}.</li>
            <li>Instagram ne télécharge pas un fichier de cet ordinateur. Meta doit ouvrir l&apos;URL HTTPS Cloudinary de l&apos;original. Sans cette adresse, aucun envoi Instagram n&apos;est tenté.</li>
            <li>TikTok refuse aussi un retour en HTTP. L&apos;URI exigée serait {https.tiktokRedirect}. Elle n&apos;est utilisable que lorsqu&apos;elle commence par https://.</li>
            <li>Une adresse publique stable demande un nom de domaine que vous possédez déjà. Pubnevo n&apos;en invente pas et n&apos;ouvre pas de service payant.</li>
          </ul>
        </Panel>
        <Panel title="Préparer la publication">
          <ul className="space-y-2 text-sm text-[var(--muted)]">
            <li>Meta, pour Facebook et Instagram. URI : {redirectUri("facebook")}</li>
            <li>LinkedIn. URI : {redirectUri("linkedin")}</li>
            <li>YouTube n&apos;est pas proposé : aucune chaîne n&apos;est reliée.</li>
            <li>TikTok reste bloqué tant que Pubnevo n&apos;a pas une adresse HTTPS.</li>
            <li>Instagram exige aussi une URL HTTPS publique du média.</li>
          </ul>
          {user.role === "owner" ? (
            <p className="mt-3 text-sm">
              <Link href="/connecteurs">Enregistrer les identifiants dans Connecteurs</Link>
            </p>
          ) : null}
        </Panel>
      </div>
    </Shell>
  );
}
