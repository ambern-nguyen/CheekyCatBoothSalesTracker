import ItemButton from "./ItemButton";

function ArtistSection({
  artist,
  items,
  onAddItem,
  editMode,
  onUpdateItemColor,
}) {
  return (
    <section className="artist-section">
      <h2>{artist.name}</h2>

      <div className="item-grid">
        {items.map((item) => (
          <ItemButton
            key={item.id}
            item={item}
            onAddItem={onAddItem}
            editMode={editMode}
            onUpdateItemColor={onUpdateItemColor}
          />
        ))}
      </div>
    </section>
  );
}

export default ArtistSection;