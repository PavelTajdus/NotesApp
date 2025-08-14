# MujNotes

Jednoduchá minimalistická aplikace pro vytváření textových a zvukových poznámek postavená na SvelteKit s Chadcn UI komponentami.

## Funkce

- ✅ Textové poznámky s podporou víceřádkového textu
- ✅ Zvukové poznámky s nahráváním přes mikrofon
- ✅ Minimalistický design založený na typografii
- ✅ Responsivní rozhraní
- ✅ Časové označení poznámek

## Technologie

- **SvelteKit** - Modern JavaScript framework
- **TypeScript** - Type safety  
- **Tailwind CSS v4** - Utility-first CSS framework
- **shadcn-svelte** - Oficiální shadcn UI komponenty pro Svelte
- **Web Audio API** - Nahrávání zvuku

## Spuštění

1. Nainstalujte závislosti:
```bash
npm install
```

2. Spusťte vývojový server:
```bash
npm run dev
```

3. Otevřete http://localhost:5173 v prohlížeči

## Build

Pro vytvoření produkční verze:
```bash
npm run build
```

## Použití

1. **Textové poznámky**: Napište text do pole a stiskněte Enter nebo klikněte na "📝 Přidat poznámku"
2. **Zvukové poznámky**: Klikněte na "🎤 Nahrát zvuk", mluvte do mikrofonu a klikněte na "⏹️ Zastavit nahrávání"
3. **Zobrazení**: Všechny poznámky se zobrazují v chronologickém pořadí s časovým označením

## Licence

MIT