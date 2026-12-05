// Bahasa Malaysia: the source of truth. en.ts and zh.ts must have exactly these keys
// (their `Dict` type makes a missing or extra key a TypeScript error).
// Words follow the glossary in docs/plan-ui-ux-i18n.md §4.6.

const ms = {
  common: {
    themeToggle: "Tukar tema cerah atau gelap",
  },
  nav: {
    home: "Utama",
    snapBill: "Bil Kilat",
    addDebt: "Catat hutang",
    reminders: "Peringatan",
    customers: "Pelanggan",
    import: "Import Buku",
    ukur: "Ukur",
    account: "Akaun",
    about: "Tentang",
    menu: "Menu",
    shopMenu: "Menu kedai",
    login: "Log masuk",
  },
  home: {
    mainNav: "Navigasi utama",
    kicker: "Buku 555 digital",
    heroLine1: "Hutang dicatat,",
    heroLine2: "pelanggan jadi saksi.",
    roleOwner: "Anda pemilik kedai ini",
    roleHelper: "Anda pembantu di kedai ini",
    switchShop: "Tukar kedai",
    tagline: "Bil, hutang dan peringatan untuk kedai anda.",
    manageShop: "Urus kedai",
    shopActions: "Tindakan kedai",
    shopTools: "Alat kedai",
    snapBillHint: "Foto pesanan jadi bil",
    addDebtHint: "Rekod hutang pelanggan",
    remindersHint: "Draf mesej WhatsApp",
    aboutLink: "Tentang Buku Saksi",
  },
};

export type Dict = typeof ms;
export default ms;
