# Opcionális AV²-próba magyarul

A kérdés: észreveszik a zöld tesztek, ha a foglalás már pontosan hat főt sem enged be? A kiinduló teszt 5 és 7 főt ellenőriz, de a 6 fős határesetet nem. A második körben a hozzáadott határteszt az eredeti kódon átmegy, a szándékosan módosított változaton elbukik.

Node.js 22+ mellett a repó gyökeréből, PowerShellben:

```powershell
node experiments/mutation-testing/run-pilot.mjs
Set-Location experiments/mutation-testing
npm.cmd ci --ignore-scripts --no-audit --no-fund
node run-pilot.mjs --with-stryker
```

Az első parancs Stryker nélkül, hálózat és telepítés nélkül fut. Az npm csak az opcionális részhez kell; a Stryker nincs mellécsomagolva. Az utolsó sorban kapod az eredménymappát. A `weak.md` és a `strong.md` mutatja az AV² saját döntését és külön a mutációs jelzést. Egyik mód sem engedélyez kiadást vagy blokkol merge-et. Részletek: [angol útmutató](README.md).
