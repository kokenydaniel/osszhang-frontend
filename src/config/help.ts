export const help = {
  auth: {
    username: 'Az e-mail-címeddel vagy a régi felhasználóneveddel is beléphetsz.',
    email: 'Ezzel az e-mail-címmel lépsz be, és erre küldjük a jelszó-visszaállító linket.',
    password: 'A fiókod jelszava. Minimum 12 karakter a regisztrációnál.',
    passwordConfirm: 'Ismételd meg a jelszót — egyeznie kell az előző mezővel.',
    firstName: 'Megjelenik az üdvözlésben és a háztartás taglistájában.',
    lastName: 'Családnév a profilodban.',
    householdName: 'Új háztartás neve — később a Beállításokban módosítható.',
  },

  dashboard: {
    balance:
      'A költségvetésben rögzített egyenleg: bevételek mínusz már kifizetett kiadások. Nem tartalmazza a Széf számláit.',
    payable:
      'Az adott hónapban esedékes, de még nem kifizetett tételek összege (kiadások + rezsi).',
    remaining:
      'Szabad keret a hónap végére: egyenleg mínusz fizetendő. Negatív érték túlköltést jelez.',
    overdue:
      'A határidőn túli, még nem rendezett tételek. Ezeket érdemes előbb kifizetni.',
    wealth:
      'Összes megtakarítás: bankszámlák és állampapírok együtt, tulajdonos szerint bontva.',
    business:
      'A vállalkozás (Little Loom) tárgyhavi árbevétele a rögzített rendelésekből.',
    utilities:
      'Rezsi mérleg: ki mennyit fizetett és ki mennyivel tartozik a partnernek. Megosztás nélkül csak a havi számlák összege.',
    debts:
      'Összes aktív hitel és kölcsön hátraléka (eredeti összeg mínusz eddig törlesztve).',
    aiBriefing:
      'AI által generált heti összefoglaló a háztartás pénzügyeiről — trendek és figyelmeztetések.',
    aiUtilities:
      'A mérőóra-leolvasások és számlák alapján keres szokatlan fogyasztást vagy ugrást.',
    pocketMoneyInterest:
      'Kiosztható havi kamat — csak az aktuális hónap utolsó napjain (alapból 3), amikor érdemes rögzíteni.',
    insuranceUpcoming:
      'Közelgő biztosítási megújítások és fedezet/lejárat — ugyanaz, mint a Biztosítások oldalon.',
    businessTax:
      'AAM éves bevételi keret becslése a rögzített rendelések alapján — a Vállalkozás éves nézetével egyezik.',
    rentalExpected:
      'Aktív ingatlanok havi bérleti díja + áthárított közös költség (NAV: bevétel), az adott hónapra.',
    rentalReceived: 'Az adott hónapban befizetés napjával rögzített bevételek összege.',
    rentalOutstanding: 'Várható bérleti díj mínusz befolyt — ami még nem érkezett be.',
    rentalOverdue: 'Esedékesség után (türelmi nap) még nem befizetett bérleti díjak.',
    receivablesOutstanding:
      'Magán kölcsönök és előlegek — összesen ennyi pénz van még nálad másoknál (a Kintlévőség modulból).',
    expectedInflows:
      'Nettó várható pénz: elmaradt bevétel + kintlévőség + rezsi egyenleg. Ha a rezsi negatív, te tartozol a partnernek — ez csökkenti az összeget.',
  },

  budget: {
    manualBalance:
      'A háztartás jelenlegi pénze (bankszámla + készpénz). A rezsi elszámolás automatikusan módosítja, ha a partner kifizet téged.',
    payable:
      'Ebben a hónapban esedékes, de még nem kifizetett kiadások és rezsi együtt. Rezsinél megosztás esetén a te részed (pl. közös 50%, saját szabály) számít — nem a teljes számla.',
    remaining: 'Becsült szabad keret: jelenlegi egyenleg mínusz a még fizetendő összeg.',
    overdue: 'Lejárt határidőjű, még nyitott tételek — sürgősségi lista.',
    missedIncome:
      'Az év elejétől a kiválasztott hónapig minden lejárt, még nem befolyt bevétel összege. Halmozódik hónapról hónapra — pl. január óta hiányzó fizetés összeadódik. A jelenlegi hónap csak akkor számít, ha annak a bevétele is lejárt.',
    plannedExpense:
      'Az adott hónapra rögzített kiadások és rezsi összesen — függetlenül attól, ki van-e már fizetve. Rezsinél megosztás esetén ugyanaz a te részed számít, mint a Fizetendőnél. A hónap elején ez mutatja, mennyi költés vár rád.',
    plannedIncome:
      'Az adott hónapra rögzített bevételek összesen — függetlenül attól, megérkezett-e már. A hónap elején ez mutatja a várható bevételt.',
    paidThisMonth:
      'Ténylegesen kifizetett kiadások és rezsi ebben a hónapban. Saját keretes tételeknél a költésnaplóban felhasznált összeg számít.',
    plannedMonthBalance:
      'Tervezett bevétel mínusz tervezett kiadás. A hónap elején is látszik, hogy a rögzített tételek alapján kijön-e a hónap, vagy hiány lesz.',
    incomeReceived:
      'Már megérkezett bevételek ebben a hónapban — kifizetettnek jelölt tételek összege.',
    aiOverspend:
      'Túlköltés = negatív havi egyenleg (befolyt bevétel − kifizetett kiadások, rezsivel együtt). A chip-ek a legnagyobb kiadási kategóriákat mutatják, nem magát a túlköltés összeget.',
    categorySummary:
      'Kategóriánkénti tényleges költés: normál kiadásnál csak kifizetett tételek; saját keretnél a felhasznált összeg, nem a teljes keret.',
    yearExpense: 'Az adott évben ténylegesen kifizetett kiadások összege (tételek, rezsi, tartozás-részletek).',
    yearIncome: 'Az adott évben befolyt bevételek összege.',
    yearNet: 'Éves bevétel mínusz éves kifizetett kiadás.',
    yearComparison: 'Összehasonlítás az előző év azonos időszakával (kifizetett kiadások alapján).',
    yearCategory: 'Kategóriánkénti kifizetett kiadás — az előző év ugyanazon kategóriájához viszonyítva.',
    yearTopCategory: 'A legnagyobb összegű kiadási kategória az évben.',
    yearInsights: 'Automatikus éves mutatók — átlag, csúcs hónap, megtakarítási arány, rezsi súly.',
    yearAi: 'AI éves összefoglaló a kifizetett tételek és kategóriák alapján — konkrét tanácsokkal.',
    yearIncomeSources: 'Befolyt bevételek kategóriánként — pl. Fizetés, Rezsi elszámolás.',
    yearMissedIncome: 'Lejárt, még nem befolyt bevételek összesítve az év hónapjaira bontva.',
    yearDebts: 'A rögzített részletfizetések alapján mutatja, havonta mennyit fizettetek ki tartozásra az adott évben. A tervezett, még ki nem fizetett részletek nem számítanak bele. A hátralévő tartozás a jelenlegi állapot, nem év végi érték.',
    yearSavings: 'Csak a „Számít a megtakarításba” kapcsolóval megjelölt számlák mozgása számít bele; a vállalkozás (Little Loom) számláján kapcsold ki ezt a kapcsolót. Havonta az elrakott és kivett összeg különbségét, a nettó félretett összeget látod: zöld, ha félretettetek, piros, ha többet vettetek ki. A beszámító számlák közötti átvezetés nem számít elrakásnak vagy kivétnek. A devizás mozgások forintra váltva szerepelnek.',
    yearLedger:
      'Saját keretes kiadások költésnapló-bontása: a keret neve alatt hol költöttél (pl. Lidl, Kifli.hu) az év rögzített költései alapján.',
    description: 'Rövid megnevezés a tételről (pl. „Lidl”, „Netflix”).',
    category: 'Költségkategória — a beállításokban szerkeszthető lista.',
    amount: 'Összeg forintban. Kiadásnál negatív előjel nem kell.',
    currency:
      'Mentés: az összeg EUR/USD-ben marad. A költségvetés számítás (Fizetendő, Marad, kategóriák) forintra vált élő árfolyamon.',
    date: 'Mikor esedékes vagy mikor történt a tranzakció.',
    paidDate: 'Ha kitöltöd, a tétel kifizetettnek számít és nem jelenik meg a fizetendő listában.',
    statusToggle:
      'Kattints a státuszra: függőben ↔ kifizetve váltás egy érintéssel. A kifizetés napja automatikusan a mai dátum lesz.',
    cloneMonth:
      'Az előző hónap költségvetési tételeit másolja a kiválasztott hónapra (esedékesség napja megmarad). Minden másolat függőben marad; saját keretes tételeknél a költésnapló üresen indul.',
    ledgerAmount: 'Mennyit használtál fel ebből a keretből / előlegből.',
    ledgerNote: 'Opcionális megjegyzés a költéshez (pl. bolt neve).',
    txTypeIntro:
      'Válaszd ki, hogyan számítson a tétel a havi cashflow-ba. A választás után is látszik a rövid magyarázat — mobilon is.',
    expenseNormal:
      'Közvetlen kiadás: a teljes összeg a „Fizetendő” / „Marad” számításban szerepel, amíg ki nem fizeted. Nem kell külön költéseket rögzíteni.',
    expenseLedger:
      'Előre lekötött keret (pl. tankolás): a tétel összege a plafon. A tényleges költéseket a költésnaplóban rögzíted. Fizetendő = keret mínusz felhasználva; kifizetettként jelölve a rögzített költések összege számít „már kifizetve” és kategória összegzésnek.',
    incomeNormal:
      'Bevétel, ami növeli a költhető egyenleget, ha kifizetettnek jelölöd (pl. fizetés, visszatérítés).',
    incomeReserve:
      'Pénz, amit ebben a hónapban félreteszel — külön „Tartalékok” listában jelenik meg. Nem növeli a cashflow „Marad” összegét, és nem helyettesíti a Megtakarítások bankszámláit.',
    reserveWarning:
      'Tartalék ≠ megtakarítás számla. Ha bankszámlán / állampapíron van a pénz, azt a Megtakarítások modulban kövesd.',
    ledgerModalIntro:
      'A saját keretes kiadásnál itt rögzíted a tényleges felhasználást. A keret összege nem változik ettől — csak a „felhasználva” sáv nő.',
  },

  debts: {
    remaining:
      'Minden aktív tartozás hátraléka: eredeti összeg − eddig törlesztve. A táblázatban látható részletekkel.',
    monthlyMin:
      'Az összes hitel havi minimum/részlet összege — ezt érdemes a költségvetésben is követni.',
    payoffEstimate:
      'Ha csak a megadott havi részletet fizeted, mikor fut ki utoljára egy hitel. Ha a kamatot nem fedi a részlet, „nincs vége” jelenik meg.',
    monthlyInterest:
      'Becsült kamat, ha a jelenlegi minimumot fizeted — összehasonlításhoz az extra befizetéseknél.',
    progress:
      'Az összes tartozásból eddig visszafizetett arány: összes törlesztve / eredeti összeg.',
    strategy:
      'Avalanche: legmagasabb kamat először (olcsóbb összesen). Snowball: legkisebb hátralék először (gyors sikerélmény).',
    strategyOrder:
      'A kiválasztott stratégia szerinti ajánlott sorrend — melyik tartozást érdemes előbb extra befizetéssel támadni.',
    extraPayment:
      'Mennyivel többet fizetsz a stratégia szerinti első hitelre a minimumon felül — reális összegeket adj meg (pl. +10–50 e Ft).',
    name: 'Felismerhető név: pl. Lakáshitel, Autóhitel, Hitelkártya.',
    targetAmount: 'A hitel eredeti főösszege vagy jelenlegi teljes tartozása forintban.',
    paidAmount: 'Eddig visszafizetett összeg. A hátralék = eredeti − eddig törlesztve.',
    interestRate:
      'Éves kamatláb százalékban (THM-hez közel). A lejárat és kamatköltség számításához kell.',
    minimumPayment:
      'A bank által előírt havi törlesztő/részlet. Ha kisebb, mint a havi kamat, a tartozás nem csökken.',
    dueDay: 'A hónap melyik napján esedékes a törlesztés (1–31). Költségvetés-emlékeztetőhöz.',
    payAmount: 'Most befizetett összeg — növeli az „eddig törlesztve” mezőt.',
    payDate: 'A tényleges befizetés napja — ez jelenik meg az előzményekben és a törlesztett tartozásoknál.',
    payNote: 'Opcionális megjegyzés a törlesztéshez (pl. „Júniusi részlet”).',
    payBudget:
      'Ha be van pipálva, ugyanakkor kiadásként is rögzíti a költségvetésben a kiválasztott kategóriával.',
    payCategory: 'Melyik költségkategóriába kerüljön a törlesztés a cashflow-ban.',
  },

  savings: {
    personal:
      'Saját és közös bankszámlák egyenlege — nem tartalmazza a Little Loom számlákat.',
    wife: 'A vállalkozáshoz / feleséghez kötött számlák és papírok összege.',
    totalWealth: 'Számlák + állampapírok együtt, minden tulajdonosra.',
    investRatio: 'Az állampapírok aránya a teljes vagyonban — likvid vs. lekötött.',
    accountName: 'Bank vagy számla neve (pl. OTP megtakarítás, Revolut).',
    currency: 'A számla pénzneme. Az árfolyam a fejlécben állítható.',
    owner: 'Kié a számla: saját, közös, vagy Little Loom.',
    invName: 'Papír megnevezése (pl. PEMÁP 2028, FixMÁP).',
    invType: 'Állampapír típusa — befolyásolja a kamatszámítást.',
    principal: 'Befektetett tőke összege vásárláskor.',
    maturityAmount: 'Lejáratkor kapott névérték (pl. DKJ 360 000 Ft). Független a MÁK aktuális értéktől, ha közben kivettél a papírból.',
    invRate: 'Éves hozam / kamat százalékban — becsléshez és dashboard emlékeztetőhöz.',
    purchaseDate: 'Mikor vásároltad a papírt.',
    maturityDate: 'Lejárat dátuma — opcionális, emlékeztetőhöz.',
    payoutAmount: 'FixMÁP-hoz hasonló: következő kamatkifizetés összege.',
    payoutDate: 'Következő kamat vagy kupon dátuma.',
    historyAmount: 'Befizetés (+) vagy kivét (−) — módosítja a számla egyenlegét.',
    historyNote: 'Opcionális megjegyzés a mozgáshoz.',
    historyEdit: 'Korábbi tétel javítása: szerkesztés gomb, majd Mentés. Törlés a kuka ikonnal.',
  },

  utilities: {
    balance:
      'Ki mennyivel tartozik a másiknak ebben a hónapban. A „Tartozás rendezése” rögzíti az elszámolást (nem új rezsi sor), és a költségvetésben bevételként vagy kiadásként jelenik meg.',
    settlementRecord:
      'A hónap rezsi-tartozása rendezve. A költségvetésben külön „Rezsi elszámolás” tételként látszik — bevétel, ha a partner fizetett neked; kiadás, ha te fizettél neki.',
    wePaid: 'Ti általatok befizetett közüzemi és egyéb rezsi összege.',
    partnerPaid: 'A partner által befizetett összeg ebben a hónapban.',
    totalBills: 'Összes rögzített rezsi tétel a kiválasztott hónapban.',
    paid: 'Már kifizetett (paidDate) rezsi tételek összege ebben a hónapban.',
    waiting: 'Még nyitott, fizetendő rezsik összege ebben a hónapban.',
    readiness: 'A hónap rezsitételeinek hány százalékát rendezték már kifizetésként.',
    cloneMonth:
      'Az előző hónap rezsi tételeit másolja a kiválasztott hónapra: ugyanaz a megnevezés, összeg, határidő napja és megosztás. Fizető és kifizetés üresen marad.',
    utilityTemplates:
      'Új hónap kitöltéséhez sablon: megnevezés, becsült összeg, esedékesség napja, megosztás. Üres lista = csak múlt havi másolás vagy kézi rögzítés.',
    payerSelect:
      'Válaszd ki, ki fizette a számlát, majd add meg a fizetés napját is (ma, tegnap vagy másik nap). A soron látszik a fizető, a dátum és a késés/korábbi fizetés.',
    statusToggle:
      'Kattints a státuszra, és add meg, mikor fizetted be (ma, tegnap vagy másik nap). Kifizetett tételnél a dátum módosítható vagy fizetetlenre állítható.',
    aiAnomaly:
      'Összeveti a korábbi hónapok fogyasztását/számláit — szokatlanul magas tételnél figyelmeztet.',
    billType: 'Közüzemi típus: villany, gáz, víz, szemét, egyéb.',
    billAmount: 'A számla végösszege forintban.',
    billDue: 'Fizetési határidő — megjelenik a fizetendő listában is.',
    settlement:
      'Ki viseli ezt a számlát? Ez határozza meg a rezsi-mérleget és hogy kinél jelenik meg költésként.',
    settlementIntro:
      'Rezsi megosztás be van kapcsolva — válaszd ki, ki fizeti ezt a konkrét számlát. A magyarázat mindig látható.',
    settlementShared:
      'Közös költség: a teljes összeg fele-fele számít. Mindketten „fizettetek” a saját felezett részt, a havi rezsi-mérlegben is ez jelenik meg.',
    settlementMine:
      'Te fizeted a teljes számlát egyedül — a teljes összeg a te oldaladon költésként, a partner felé tartozás jelezhető a mérlegben.',
    settlementPartner:
      'A partner fizeti a teljes számlát — nálad ez nem számít közvetlen költésnek, csak nyilvántartás és a mérleg számára.',
  },

  meters: {
    chart: 'Mérőóra állások időbeli alakulása — ugrás vagy csökkenés is látszik.',
    aiAnomaly: 'AI keres szokatlan fogyasztási mintát az elmúlt leolvasások alapján.',
    meterSelect: 'Melyik mérőhöz tartozik a leolvasás (villany, gáz, víz…).',
    readingDate: 'Mikor olvastad le az órát.',
    readingValue: 'Az óra aktuális állása a megadott mértékegységben (kWh, m³…).',
    estimateYear: 'Melyik év fogyasztását becsüljük.',
    estimateMonth: 'Melyik hónap — az elmúlt leolvasások trendjéből számol.',
    newMeterName: 'Felismerhető név (pl. „Villany főóra”).',
    newMeterUnit: 'Mértékegység: kWh, m³, GJ stb.',
    newMeterLocation: 'Hol van az óra (pl. pince, garázs) — csak megjegyzés.',
  },

  business: {
    monthlyRevenue: 'A kiválasztott hónapban rögzített rendelések összértéke.',
    paid: 'Már beérkezett / lekönyvelt összeg (kifizetve státusz).',
    pending: 'Még nem teljesült befizetés — kintlévőség.',
    margin: 'Bevétel mínusz becsült költség — ha van költség mező.',
    aiStrategist: 'AI elemzi a csatornákat és a kintlévőséget — javaslatokkal.',
    orderDate: 'Rendelés vagy számla dátuma.',
    customer: 'Vevő vagy megrendelő neve.',
    orderAmount: 'Rendelés bruttó összege forintban.',
    channel: 'Honnan jött: webshop, piactér, egyéb csatorna.',
    paymentMethod: 'Utalás, kártya, utánvét stb.',
    provider: 'Fizetési szolgáltató (Barion, Stripe…), ha van.',
    destination: 'Hová érkezett a pénz: bankszámla vagy platform.',
    paidDateBiz: 'Tényleges kifizetés napja — ettől számít „beérkezettnek”.',
    invoiceNumber: 'Számla sorszáma könyveléshez.',
    paymentSection: 'Mikor érkezett meg a pénz és milyen számla tartozik hozzá — ettől lesz „beérkezett” a rendelés.',
    conversion:
      'A havi rendelések hány százalékánál érkezett meg a befizetés (RENDBEN / kifizetve státusz).',
    ytd: 'Year-to-date: az adott év elejétől összes rögzített forgalom.',
    aov: 'Average Order Value — átlagos rendelési érték: forgalom / rendelésszám.',
    topChannel: 'Legnagyobb árbevételű értékesítési csatorna az időszakban.',
    channelCount: 'Hány különböző értékesítési csatornán volt eladás.',
  },

  settings: {
    firstName: 'Megjelenik a háztartás tagjai előtt és az üdvözlésben.',
    lastName: 'Családnév — profil és meghívások.',
    username: 'Belépési név — csak az admin módosíthatja új fiók létrehozásával.',
    password: 'Legalább 12 karakter, a jelenlegi jelszó megadásával. A mentés után azonnal érvényes.',
    passwordConfirm: 'Ismételd meg az új jelszót — egyeznie kell.',
    householdName: 'A háztartás neve a felületen és meghívásoknál.',
    businessName: 'Vállalkozás megjelenő neve (pl. Little Loom).',
    shopifyUrl:
      'A bolt admin címe, pl. bolt-neve.myshopify.com — a Shopify Admin → Beállítások → Bolt részletei alatt találod.',
    shopifyToken:
      'Shopify Admin API hozzáférési token (shpat_… előtaggal). A Shopify Adminban: Beállítások → Alkalmazások és értékesítési csatornák → Alkalmazások fejlesztése → Alkalmazás létrehozása → Admin API jogosultságok (orders olvasás) → Token telepítése / megtekintése. Csak a szerveren tároljuk titkosítva, soha ne oszd meg nyilvánosan.',
    sumupMerchantCode:
      'SumUp Merchant kód (pl. MH4H92C7) — a SumUp Dashboard → Fiók / Bolt adatai alatt, vagy a tranzakciók URL-jében.',
    sumupApiKey:
      'SumUp API kulcs (sup_sk_…). SumUp Developer / Dashboard → API kulcsok. Szükséges jogosultság: tranzakció előzmények (transactions.history) és profil / kifizetések (user.profile vagy user.profile_readonly). Titkosítva tároljuk.',
    splitPartner: 'Rezsi megosztásnál a másik fél háztartási tagja.',
    inviteUsername: 'Az új tag ezzel a felhasználónévvel lép be (kisbetű, pl. anna).',
    invitePassword: 'Ideiglenes jelszó — első belépés után érdemes cserélni.',
    inviteRole: 'Tulajdonos: mindent lát és szerkeszt, meghívhat másokat. Szerkesztő: látja és szerkeszti a közös pénzügyeket. Csak néző: mindent lát, semmit nem módosít. Részleges résztvevő: csak a rezsit és a saját részét látja.',
    invitePermissions: 'Mely modulokat láthatja az új tag (ha nem admin).',
    categoryName: 'Költségkategória neve a költségvetésben.',
    pocketMoneyEntryType:
      'Kiosztás: adsz zsebpénzt (növeli az egyenleget). Költés: elköltött összeg (csökkenti). Korrekció: ha a számított egyenleg nem stimmel a valósággal — pl. kezdő összeg vagy maradt készpénz (szintén növeli).',
    pocketMoneyBalance:
      'Az egyenleg a kiválasztott hónap végéig összesítve jelenik meg — nem nullázódik minden hónapban. A táblázat csak az adott hónap mozgásait listázza.',
    pocketMoneyInterest:
      'A Kamatozás almenüben: kamat %, hogy a teljes egyenlegre vagy csak a hónapban kiosztott zsebpénzre számolunk, és hogy csak spórolás esetén jár-e, vagy költés után a bent maradtra is. A kiosztható kamat figyelmeztetés és a rögzítés gomb csak az aktuális hónap utolsó napjain jelenik meg (alapból 3 nap), mert addig változhatnak a költések.',
    insuranceReminder:
      'A beállításokban megadott napok számával előtte listázzuk a megújítást és a fedezet végét. Lejárt dátum „lejárt” jelzéssel.',
    insurancePolicy:
      'Szerződés típusa: általános vagy élet / befektetési alap (befizetett összeg = alapérték, frissíthető). Díjmentesített szerződésnél nincs fizetendő díj. Fizetési gyakoriság (havi, negyedéves, féléves, éves) és induló hónap: ha be van kapcsolva a költségvetés-szinkron, a díjak automatikusan megjelennek a költségvetésben (mint a hitel törlesztések). Megújítás és fedezet dátuma külön mező. Ha a fedezet vége múltbeli, a szerződés automatikusan megszűnt / lejárt.',
    insuranceAttachment:
      'PDF dokumentumok csatolása szerződésenként (kötvény, ajánlat, melléklet). Csatolás funkció és Premium szükséges.',
    insuranceDelete:
      'Törléskor a szerződés eltűnik a listából; a költségvetésben a múltbeli (törlés előtti) hónapok díjai megmaradnak, a jövőbeli szinkronizált tételek nem jelennek meg többé.',
    deleteHousehold:
      'Véglegesen törli a háztartást, az összes pénzügyi adatot és minden családtag fiókját. Nem vonható vissza.',
    rentalProperty:
      'Bérleti díj és áthárított közös költség (bérlő fizeti) = várható bevétel. Esedékesség napja, megállapodások, szerződés feltöltése. Költségvetés-szinkron: befizetéskor bevételként jelenik meg a költségvetésben.',
    rentalIncome:
      'Havi tétel ingatlanonként: bérleti díj, közös ktg. áthárítás, esedékesség és befizetés napja. Üres befizetés = még nem érkezett — lejárt figyelmeztetés esedékesség után.',
    rentalExpense:
      'Tulajdonosi költség (felújítás, karbantartás, társasházi közös ktg. ha te fizeted) — nem keverendő a bérlőtől számlázott díjjal. Adózásnál külön költségként vezethető.',
    rentalExport: 'Éves CSV export: ingatlanok és havi bevételek (pontosvesszővel elválasztva, Excelhez).',
  },
  travel: {
    destination: 'Úti cél — város vagy régió. Külföldnél a költség becslés forintban, de EUR árfolyam megjegyzéssel.',
    origin: 'Indulási hely — autó/vonat költséghez. Alapértelmezés: Budapest.',
    duration: 'Az utazás teljes napjainak száma (max. 90).',
    budget: 'A teljes utazásra szánt keret forintban. Ha irreálisan alacsony, a terv a reális minimumot mutatja.',
    targetDate: 'Tervezett indulás — megtakarítási terv és havi félretétel számításához.',
    travelers: 'Utazók száma — szállás, étkezés és jegyek költségét szorozza.',
    tripStyle: 'Utazás jellege — befolyásolja a napi program és költség szintet.',
    accommodation: 'Szállás preferencia — hostel, apartman vagy hotel ársáv.',
    transportMode:
      'Közlekedés: autó (üzemanyag + útdíj + parkolás), repülő (realisztikus jegy), vonat/busz, vagy vegyes minimum.',
    transportBooked:
      'Ha a repülőjegy / vonatjegy / autó utazás már megvan, a közlekedési költség nem számít újra — csak a helyszíni kiadások.',
    accommodationBooked:
      'Ha a szállás már le van foglalva vagy megvan, a szállásköltség nem számít újra — csak étkezés, programok és egyéb kiadások.',
    carConsumption: 'Autó fogyasztása liter/100 km — pl. 6.5 (kompakt) vagy 9 (SUV). Ez alapján számol az üzemanyagár.',
    saveGoal: 'Megtakarítási célként menti a becsült összköltséget — megjelenik a Megtakarítások modulban és a költségvetésben.',
    financialFit:
      'Összefoglaló: a Marad, a megtakarítás, a rendelkezésre álló összeg és a havi kapacitás alapján dönti el, befér-e az utazás.',
    financialFitDisposable:
      'Az aktuális hónap szabad kerete a költségvetésben — ugyanaz, mint a „Marad” kártya. Pillanatkép az adott hónapra, nem havi átlag.',
    financialFitTravelSavings:
      '„Számít a felső összesítőbe” tételek forintra váltva (ugyanaz az árfolyam, mint a Megtakarítások oldalon). Kimarad: Államkincstár és a külön csoport (pl. vállalkozás). A lista a beleszámított és kimaradó tételeket mutatja.',
    financialFitAvailable:
      'Marad + utazásra számítható megtakarítás. Ez áll rendelkezésre az utazás fedezetére most.',
    financialFitTripCost:
      'Az AI által becsült teljes utazási költség. Ha a rendelkezésre álló összeg nem fedezi, a hiányt havi félretétellel lehet pótolni az indulásig.',
    financialFitMonthlyCapacity:
      'Az elmúlt 3 hónap átlagos többlete: bevétel − kifizetett kiadás. Megmutatja, mennyit tudsz havonta félretenni — nem ugyanaz, mint a Marad.',
    financialFitMonthlyRequired:
      'Ennyi Ft havi megtakarítás kellene a hiány pótlásához a megadott indulásig.',
    comparison: 'Minimum (padló), megadott keret, aktuális terv és komfort szint összehasonlítása.',
    costAdjustments:
      'A tételeket kifizetettnek jelölheted (nem számít a hátralévőbe), kizárhatod (pl. nincs biztosítás), módosíthatod az összeget, vagy adhatsz hozzá újat. A „Befér az utazás?” a hátralévő költség alapján számol újra.',
    costSplit:
      'Megosztott tételnél a teljes összeg több fél között oszlik (pl. 2 = két házaspár felezi a szállást). A költségvetésbe és a „Belefér” számításba csak a mi részünk kerül.',
  },
} as const;

export const HELP = help;
