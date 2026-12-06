import ClubApp from "./club/ClubApp";
import { editionHeading, tagline } from "./lib/text";

const currentEdition = {
  id: "edition-2027-03",
  city: "Düsseldorf",
  startDate: "2027-03-01",
  endDate: "2027-03-31",
};

export default function App() {
  return (
    <main>
      <h1>rundex</h1>
      <p>{tagline()}</p>
      <p>{editionHeading(currentEdition)}</p>
      <ClubApp />
    </main>
  );
}
