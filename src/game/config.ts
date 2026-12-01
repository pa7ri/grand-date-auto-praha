// Edit these to personalise the gift.
export const HERO_NAME = "Marco";
export const HER_NAME = "Patri";

// --- Intro: shown page by page before the game starts (GTA-style briefing). ---
export const INTRO_PAGES = [
  `Es una nevada tarde de diciembre en Praha. ${HERO_NAME}, estás parado en la Plaza de Wenceslao, con el aliento empañándose por el frío.`,
  `Esta noche tienes una cita con ${HER_NAME} en el Teatro Nacional.`,
  `Antes de ir, necesitas sus galletas favoritas, un buen café y un traje elegante. Sin presión.`,
  `Dicen por ahí que las mejores galletas de la ciudad están en una tienda muy específica. Elige con sabiduría.`,
];

// --- Location pick dialog ---
export const LOCATION_PROMPT = "Aquí no puede haber la menor duda";
export const LOCATION_WRONG: Record<string, string> = {
  tesco: "¿Tesco? ¿Para una cita? Nunca te dejaría olvidarlo.",
  albert: "Albert está bien para la leche, no para impresionar a nadie.",
  zabka: "¿Žabka a esta hora? Eso es un antojo de las 2am, no una historia de amor.",
};
export const LOCATION_RIGHT = "Marks & Spencer. Claro que sí. Vamos.";

// --- Inside the shop ---
export const SHOP_WELCOME = "Bienvenido a Marks & Spencer. La panadería al frente, la ropa de caballero al fondo.";

// Named NPCs you'll meet inside (edit to personalise).
export const BARISTA_NAME = "Lukáš";
export const WAITRESS_NAME = "Tereza";

// Cookies (bakery shelf) - the waitress greets you here
export const WAITRESS_INTRO = `${WAITRESS_NAME}: "¡Hola! Todo está recién salido del horno."`;
export const SWEET_PROMPT = "Elige NUESTROS dos favoritos (uno de él, uno de ella), luego confirma.";
export const SWEET_WRONG = "No son exactamente sus favoritos. Inténtalo de nuevo.";
export const SWEET_DONE = "Cronut de frambuesa y crema de limón Y galletas de chocolate blanco y limón. Se va a derretir. ✓";

// Coffee (La Marzocco) - the newbie barista can't do it, so Marco steps in
export const BARISTA_INTRO = `${BARISTA_NAME}: "Ehh... es mi primer día y NO tengo idea de cómo usar esta La Marzocco. ¿Puedes hacerlo tú?!"`;
export const COFFEE_INTRO = "Prepara un flat white para Patri. Toca cada utensilio en el orden correcto y mira cómo toma forma tu café.";
export const COFFEE_WRONG = "Todavía no. Tu progreso está guardado; prueba otro utensilio o pide una pista.";
export const COFFEE_DONE = "Un flat white perfecto, con hojita y todo. ☕ ✓";
export const COFFEE_HINTS = [
  "Empieza por moler los granos frescos.",
  "Prensa el café para que el agua pase de manera uniforme.",
  "Encaja el portafiltro en la máquina.",
  "Extrae el espresso: esta es la base de tu flat white.",
  "Vaporiza la leche hasta conseguir una microespuma suave.",
  "Vierte la leche y dibuja una hojita para terminar.",
];
export const COFFEE_FEEDBACK = [
  "Granos molidos. ¡Qué aroma!",
  "Café prensado, listo para la máquina.",
  "Portafiltro colocado. Todo listo para extraer.",
  "Un espresso recién hecho. Ahora falta la leche.",
  "Leche sedosa, con microespuma fina.",
  "¡La hojita quedó perfecta! Tu flat white está listo.",
];

// Suit (fitting room)
export const SUIT_PROMPT = "Cita en el Teatro Nacional. ¿Qué te vas a poner?";
export const SUIT_BAD: Record<string, string> = {
  tweed: "Acogedor, pero parecerá que vas a cortar leña.",
  loud: "Atrevido. Demasiado atrevido. Resérvalo para el Fasching.",
  tracksuit: "Para nada. Esto es el Teatro Nacional, no el gimnasio.",
};
export const SUIT_GOOD = "Elegante traje azul marino. Ahora sí pareces alguien por quien vale la pena esperar. ✓";

export const FINAL_MESSAGE =
  "Toma el solecito, disfruta de tu gente y come riquisimo para recuperar energias que a la vuelta tendremos muchisimas historias que compartir y seguir batallandole juntos al invierno. Ya te extraño";

// Final romantic script, shown page by page after Marco reaches Patri.
export const ENDING_PAGES: string[] = [
    `${HER_NAME}: "¡Hola, amor! ¡Justo a tiempo! Y además trajiste café y bollitos. Ufff, huele deli, deli ☕🍪 (¡Y el cafecito también!)"`,
    `${HERO_NAME}: "¡Sí, tiempo récord! El barista intentó pararme, pero honestamente... mi café es mejor. Deberían contratarme, jaja."`,
    `${HER_NAME}: "Ninguna duda, y más después de ese curso que tomaste."`,
    `${HERO_NAME}: "No sé a qué te refieres, pero entremos, que nos estamos congelando..."`,
    `${HER_NAME}: "¡Siiii, qué ganitas! ¿Trajiste los tickets?"`,
    `${HERO_NAME}: "¡Los boletos! Los dejé en la otra chamarra."`,
    `${HER_NAME}: "Amor, el verdadero regalo es estar contigo. Pero, sin saberlo, siempre lo has llevado contigo. Mira en la tapa de la cajita roja 🎁"`,
    `${HER_NAME}: "Veselé Vánoce, ${HERO_NAME} ❤  Te quiero mucho, mucho."`,
];
