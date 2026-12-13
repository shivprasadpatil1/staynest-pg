import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Plus, Search, Trash2 } from 'lucide-react';
import {
  createProperty,
  createRoom,
  deleteRoom,
  listProperties,
  listRooms,
  updateBedStatus,
  type Bed,
  type BedStatus,
} from '../lib/api';

const BED_STYLES: Record<BedStatus, string> = {
  occupied: 'bg-[#42594B] text-cream',
  vacant: 'bg-mint text-deep hover:opacity-80',
  maintenance: 'bg-amber-soft text-amber-ink hover:opacity-80',
};

const FILTERS: { label: string; value: BedStatus | 'all' }[] = [
  { label: 'All rooms', value: 'all' },
  { label: 'Vacant bed', value: 'vacant' },
  { label: 'Occupied', value: 'occupied' },
  { label: 'Maintenance', value: 'maintenance' },
];

const inputClass =
  'mt-1.5 w-full rounded-xl border border-line bg-cream px-3.5 py-2.5 text-sm font-medium outline-none focus:border-sage';

export default function Rooms() {
  const queryClient = useQueryClient();
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>('');
  const [filter, setFilter] = useState<BedStatus | 'all'>('all');
  const [search, setSearch] = useState('');
  const [showPropertyForm, setShowPropertyForm] = useState(false);
  const [showRoomForm, setShowRoomForm] = useState(false);
  const [error, setError] = useState('');

  const [propertyForm, setPropertyForm] = useState({
    name: '',
    city: 'Pune',
    area: '',
    address: '',
    amenities: 'Wi-Fi, Food, Laundry',
  });
  const [roomForm, setRoomForm] = useState({
    floor: 1,
    roomNumber: '',
    capacity: 3,
    rentPerBed: 7500,
  });

  const propertiesQuery = useQuery({
    queryKey: ['properties'],
    queryFn: listProperties,
  });
  const properties = propertiesQuery.data ?? [];
  const activePropertyId = selectedPropertyId || properties[0]?._id || '';
  const activeProperty = properties.find((p) => p._id === activePropertyId);

  const roomsQuery = useQuery({
    queryKey: ['rooms', activePropertyId],
    queryFn: () => listRooms(activePropertyId),
    enabled: Boolean(activePropertyId),
  });
  const rooms = roomsQuery.data ?? [];

  const visibleRooms = useMemo(
    () =>
      rooms.filter((room) => {
        const matchesSearch = room.roomNumber
          .toLowerCase()
          .includes(search.trim().toLowerCase());
        const matchesFilter =
          filter === 'all' || room.beds.some((bed) => bed.status === filter);
        return matchesSearch && matchesFilter;
      }),
    [rooms, search, filter],
  );

  const totals = useMemo(() => {
    const beds = rooms.flatMap((room) => room.beds);
    return {
      rooms: rooms.length,
      beds: beds.length,
      vacant: beds.filter((bed) => bed.status === 'vacant').length,
      occupied: beds.filter((bed) => bed.status === 'occupied').length,
    };
  }, [rooms]);

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['properties'] });
    void queryClient.invalidateQueries({ queryKey: ['rooms', activePropertyId] });
  }

  const propertyMutation = useMutation({
    mutationFn: () =>
      createProperty({
        name: propertyForm.name,
        city: propertyForm.city,
        area: propertyForm.area,
        address: propertyForm.address || undefined,
        amenities: propertyForm.amenities
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),
      }),
    onSuccess: (property) => {
      setSelectedPropertyId(property._id);
      setShowPropertyForm(false);
      setError('');
      refresh();
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Something went wrong'),
  });

  const roomMutation = useMutation({
    mutationFn: () => createRoom(activePropertyId, roomForm),
    onSuccess: () => {
      setShowRoomForm(false);
      setRoomForm((prev) => ({ ...prev, roomNumber: '' }));
      setError('');
      refresh();
    },
    onError: (err) => setError(err instanceof Error ? err.message : 'Something went wrong'),
  });

  const bedMutation = useMutation({
    mutationFn: (bed: Bed) =>
      updateBedStatus(bed._id, bed.status === 'vacant' ? 'maintenance' : 'vacant'),
    onSuccess: refresh,
    onError: (err) => setError(err instanceof Error ? err.message : 'Something went wrong'),
  });

  const deleteRoomMutation = useMutation({
    mutationFn: (roomId: string) => deleteRoom(activePropertyId, roomId),
    onSuccess: refresh,
    onError: (err) => setError(err instanceof Error ? err.message : 'Something went wrong'),
  });

  function submitProperty(event: FormEvent) {
    event.preventDefault();
    propertyMutation.mutate();
  }

  function submitRoom(event: FormEvent) {
    event.preventDefault();
    roomMutation.mutate();
  }

  if (propertiesQuery.isLoading) {
    return <p className="py-16 text-center text-sm font-semibold text-muted">Loading properties…</p>;
  }

  return (
    <div>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight">Rooms &amp; Beds</h1>
          <p className="mt-1 text-sm text-muted">
            {activeProperty
              ? `${activeProperty.name} · ${activeProperty.area}, ${activeProperty.city} · ${totals.beds} beds · ${totals.vacant} vacant`
              : 'Pehle apna pehla PG property add karo'}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowPropertyForm((v) => !v)}
            className="flex items-center gap-1.5 rounded-full bg-mint px-4 py-2.5 font-display text-sm font-extrabold text-deep"
          >
            <Building2 size={16} /> Add property
          </button>
          {activeProperty && (
            <button
              onClick={() => setShowRoomForm((v) => !v)}
              className="flex items-center gap-1.5 rounded-full bg-deep px-4 py-2.5 font-display text-sm font-extrabold text-cream"
            >
              <Plus size={16} /> Add room
            </button>
          )}
        </div>
      </header>

      {error && (
        <p className="mt-4 rounded-xl bg-rose-soft px-4 py-3 text-sm font-semibold text-rose-ink">
          {error}
        </p>
      )}

      {properties.length > 1 && (
        <div className="mt-5 flex flex-wrap gap-2">
          {properties.map((property) => (
            <button
              key={property._id}
              onClick={() => setSelectedPropertyId(property._id)}
              className={`rounded-full px-4 py-2 text-sm font-extrabold ${
                property._id === activePropertyId
                  ? 'bg-deep text-cream'
                  : 'border border-line bg-card text-muted'
              }`}
            >
              {property.name}
            </button>
          ))}
        </div>
      )}

      {showPropertyForm && (
        <form
          onSubmit={submitProperty}
          className="mt-5 grid gap-4 rounded-3xl border border-line bg-card p-5 sm:grid-cols-2"
        >
          <label className="text-sm font-bold">
            Property name
            <input
              required
              value={propertyForm.name}
              onChange={(e) => setPropertyForm({ ...propertyForm, name: e.target.value })}
              placeholder="Sunrise PG"
              className={inputClass}
            />
          </label>
          <label className="text-sm font-bold">
            Area
            <input
              required
              value={propertyForm.area}
              onChange={(e) => setPropertyForm({ ...propertyForm, area: e.target.value })}
              placeholder="Koregaon Park"
              className={inputClass}
            />
          </label>
          <label className="text-sm font-bold">
            City
            <input
              required
              value={propertyForm.city}
              onChange={(e) => setPropertyForm({ ...propertyForm, city: e.target.value })}
              className={inputClass}
            />
          </label>
          <label className="text-sm font-bold">
            Amenities (comma se alag karo)
            <input
              value={propertyForm.amenities}
              onChange={(e) =>
                setPropertyForm({ ...propertyForm, amenities: e.target.value })
              }
              className={inputClass}
            />
          </label>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={propertyMutation.isPending}
              className="rounded-full bg-deep px-5 py-3 font-display text-sm font-extrabold text-cream disabled:opacity-60"
            >
              {propertyMutation.isPending ? 'Saving…' : 'Save property'}
            </button>
          </div>
        </form>
      )}

      {showRoomForm && activeProperty && (
        <form
          onSubmit={submitRoom}
          className="mt-5 grid gap-4 rounded-3xl border border-line bg-card p-5 sm:grid-cols-4"
        >
          <label className="text-sm font-bold">
            Floor
            <input
              type="number"
              min={0}
              required
              value={roomForm.floor}
              onChange={(e) => setRoomForm({ ...roomForm, floor: Number(e.target.value) })}
              className={inputClass}
            />
          </label>
          <label className="text-sm font-bold">
            Room number
            <input
              required
              value={roomForm.roomNumber}
              onChange={(e) => setRoomForm({ ...roomForm, roomNumber: e.target.value })}
              placeholder="101"
              className={inputClass}
            />
          </label>
          <label className="text-sm font-bold">
            Sharing (beds)
            <input
              type="number"
              min={1}
              max={10}
              required
              value={roomForm.capacity}
              onChange={(e) => setRoomForm({ ...roomForm, capacity: Number(e.target.value) })}
              className={inputClass}
            />
          </label>
          <label className="text-sm font-bold">
            Rent per bed (₹)
            <input
              type="number"
              min={0}
              required
              value={roomForm.rentPerBed}
              onChange={(e) =>
                setRoomForm({ ...roomForm, rentPerBed: Number(e.target.value) })
              }
              className={inputClass}
            />
          </label>
          <div className="sm:col-span-4">
            <button
              type="submit"
              disabled={roomMutation.isPending}
              className="rounded-full bg-deep px-5 py-3 font-display text-sm font-extrabold text-cream disabled:opacity-60"
            >
              {roomMutation.isPending
                ? 'Saving…'
                : `Save room — ${roomForm.capacity} beds auto ban jayenge`}
            </button>
          </div>
        </form>
      )}

      {!activeProperty && !showPropertyForm && (
        <div className="mt-8 rounded-3xl border border-dashed border-line bg-card px-6 py-14 text-center">
          <p className="font-display text-xl font-extrabold">Abhi koi property nahi hai</p>
          <p className="mx-auto mt-2 max-w-sm text-sm text-muted">
            Upar “Add property” se apna pehla PG add karo. Phir rooms aur beds banana start hoga.
          </p>
        </div>
      )}

      {activeProperty && (
        <>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <label className="flex min-w-52 flex-1 items-center gap-2 rounded-full border border-line bg-card px-4 py-2.5 text-sm text-muted sm:max-w-xs">
              <Search size={16} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Room number search karo"
                className="w-full bg-transparent font-medium text-ink outline-none"
              />
            </label>
            {FILTERS.map((item) => (
              <button
                key={item.value}
                onClick={() => setFilter(item.value)}
                className={`rounded-full px-3.5 py-2 text-xs font-extrabold ${
                  filter === item.value
                    ? 'bg-mint text-deep'
                    : 'border border-line bg-card text-muted'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap gap-4 text-xs font-semibold text-muted">
            <span>
              <i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full bg-[#42594B]" />
              Occupied
            </span>
            <span>
              <i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full bg-sage" />
              Vacant — click karke maintenance mark karo
            </span>
            <span>
              <i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full bg-[#D9A94A]" />
              Maintenance
            </span>
          </div>

          {roomsQuery.isLoading ? (
            <p className="py-14 text-center text-sm font-semibold text-muted">Rooms load ho rahe hain…</p>
          ) : visibleRooms.length === 0 ? (
            <div className="mt-6 rounded-3xl border border-dashed border-line bg-card px-6 py-12 text-center">
              <p className="font-display text-lg font-extrabold">Koi room nahi mila</p>
              <p className="mt-1 text-sm text-muted">
                “Add room” se pehla room banao — beds apne aap ban jayenge.
              </p>
            </div>
          ) : (
            <section className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {visibleRooms.map((room) => {
                const freeBeds = room.beds.filter((bed) => bed.status === 'vacant').length;
                const hasOccupied = room.beds.some((bed) => bed.status === 'occupied');
                return (
                  <article
                    key={room._id}
                    className="rounded-3xl border border-line bg-card p-5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-display text-lg font-extrabold">
                          Room {room.roomNumber}
                        </h3>
                        <p className="text-xs text-muted">
                          Floor {room.floor} · {room.capacity} sharing
                        </p>
                      </div>
                      {!hasOccupied && (
                        <button
                          title="Delete room"
                          onClick={() => deleteRoomMutation.mutate(room._id)}
                          className="rounded-full p-2 text-muted hover:bg-rose-soft hover:text-rose-ink"
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                      {room.beds.map((bed) => (
                        <button
                          key={bed._id}
                          disabled={bed.status === 'occupied' || bedMutation.isPending}
                          onClick={() => bedMutation.mutate(bed)}
                          title={
                            bed.status === 'occupied'
                              ? 'Occupied bed manually change nahi hota'
                              : bed.status === 'vacant'
                                ? 'Maintenance mark karo'
                                : 'Vacant mark karo'
                          }
                          className={`rounded-xl px-3 py-2 text-xs font-extrabold ${BED_STYLES[bed.status]}`}
                        >
                          {bed.label} ·{' '}
                          {bed.status === 'vacant'
                            ? 'Vacant'
                            : bed.status === 'occupied'
                              ? 'Occupied'
                              : 'Repair'}
                        </button>
                      ))}
                    </div>

                    <div className="mt-4 flex items-center justify-between text-xs text-muted">
                      <span>₹{room.rentPerBed.toLocaleString('en-IN')} / bed</span>
                      <b className="text-ink">
                        {freeBeds > 0 ? `${freeBeds} bed free` : 'Full'}
                      </b>
                    </div>
                  </article>
                );
              })}
            </section>
          )}
        </>
      )}
    </div>
  );
}
