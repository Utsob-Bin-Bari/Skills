---
name: react-native-maps
description: "Production-grade map integration for React Native / Expo apps. Covers four features: (1) therapist service area selection by tap + radius + postcode, (2) navigate to client location via deep-link, (3) cost-efficient real-time therapist location tracking on client side using pull-on-open strategy, (4) nearby therapists discovery map with multi-marker display and profile callout. Pulled from and designed to stay consistent with a production booking app's architecture, patterns, folder structure, and component design."
metadata:
  author: Utsob
  version: 1.0.0
  category: mobile-development (react-native)
  tags: [react-native, expo, maps, location, google-maps, react-native-maps, expo-location, real-time, therapist]
---

# React Native Maps Integration Skill

> **Source codebase**: a production booking app (`/packages/app/components/common/`, `/packages/config/src/helpers/`)
> This skill is designed to extend the existing map infrastructure. Always read the codebase first before touching anything.

---

## Pre-Implementation Protocol (MANDATORY — Do This Every Time)

Before writing a single line of code:

```
1. Read the existing map components:
   - packages/app/components/common/native-map-view.component.tsx
   - packages/app/components/common/circle-pointed-map-view.component.tsx
   - packages/app/components/common/location-picker-sheet.component.tsx
   - packages/app/components/common/google-map-input-modal.component.tsx

2. Read the types and utilities:
   - packages/config/src/helpers/index.ts  (TLocationWithLatLong, getPlaceNameFromCoordinates, getCoordinateDistance)
   - packages/config/src/services/client-home/index.ts  (ServiceFilters type)
   - packages/config/src/env/native-env.ts  (GOOGLE_MAPS_API_KEY)

3. Read the UI primitives used in the project:
   - packages/app/ui/input/map-input.ui.tsx
   - packages/app/ui/sheet/  (SheetUIComponent)
   - packages/app/ui/button/

4. Check the feature screen you are adding the map to — understand its existing state management, API hooks, and form library.

5. Identify reusable components before creating new ones.
```

**Never duplicate existing components. Never create a new utility if one already exists in `packages/config/src/helpers/index.ts`.**

---

## Dependency Checklist

These are already in the source app. Verify they are installed in the target project. If not, install:

```bash
yarn add react-native-maps expo-location react-native-google-places-autocomplete react-native-maps-directions
```

Environment variables needed:
```
EXPO_PUBLIC_GOOGLE_MAPS_API_KEY=your_key   # native
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=your_key   # web
```

Both are read via `getEnvVars().GOOGLE_MAPS_API_KEY` from `@app/config`.

---

## Shared Types

These already live in `packages/config/src/helpers/index.ts`. Import from there — never redefine them:

```typescript
export type TLocationWithLatLong = {
  location: string;    // formatted address string
  placeId: string;     // Google Places ID
  region: string;
  city: string;
  country: string;
  postCode: string;
  latitude: number;
  longitude: number;
};
```

For therapist location tracking, extend with a timestamp:

```typescript
// Define alongside feature-specific types, not in shared config unless reused elsewhere
export type TTherapistLiveLocation = {
  therapistId: string;
  latitude: number;
  longitude: number;
  updatedAt: string; // ISO string from backend
};
```

---

## Feature 1 — Therapist Service Area Selection

**What it does**: Therapist taps on the map to set a center point, adjusts a radius slider, and optionally enters a postcode. The system saves a list of service zones. The map shows the selected area as a green circle overlay.

### When to use existing components vs. extend

- **Reuse** `CirclePointedMapView` for the read-only preview of a saved zone.
- **Extend** `LocationRadiusMap` (native-map-view) to support tap-to-set-center. The base component currently only uses GPS. You need to wire up `onPress` on the `MapView` to let therapists tap a point on the map.
- **Reuse** `LocationPickerSheet` for the initial location search (Google Places or GPS), then hand off coordinates to the new tap-capable map component.

### Implementation Steps

**Step 1 — Create `TherapistAreaSelectorMap` component**

Location: `packages/app/components/common/therapist-area-selector-map.component.tsx`

This extends the existing `LocationRadiusMap` with:
- `onPress` on `MapView` to update center coordinates (tapping the map)
- Postcode input field below the slider
- "Save Zone" button that calls `onZoneConfirmed`

```tsx
import MapView, { Circle, Marker, PROVIDER_GOOGLE, type MapPressEvent } from "react-native-maps";
import * as Location from "expo-location";
import { useEffect, useMemo, useState } from "react";
import { StyleSheet } from "react-native";
import { View, Text, Slider, Input } from "@app/ui";
import { type TLocationWithLatLong, getPlaceNameFromCoordinates, getEnvVars } from "@app/config";
import { PrimaryButton } from "@app/app/ui/button";

export type TServiceZone = {
  center: { latitude: number; longitude: number };
  radiusKm: number;
  postCode: string;
  address: string;
};

type TherapistAreaSelectorMapProps = {
  initialZone?: TServiceZone;
  onZoneConfirmed: (zone: TServiceZone) => void;
  maxRadiusKm?: number;
};

export const TherapistAreaSelectorMap: React.FC<TherapistAreaSelectorMapProps> = ({
  initialZone,
  onZoneConfirmed,
  maxRadiusKm = 50,
}) => {
  const [center, setCenter] = useState<{ latitude: number; longitude: number } | null>(
    initialZone?.center ?? null
  );
  const [radius, setRadius] = useState(initialZone?.radiusKm ?? 10);
  const [postCode, setPostCode] = useState(initialZone?.postCode ?? "");
  const [address, setAddress] = useState(initialZone?.address ?? "");

  // Request GPS and set initial center if no initialZone provided
  useEffect(() => {
    if (initialZone) return;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") return;
      const loc = await Location.getCurrentPositionAsync({});
      setCenter({ latitude: loc.coords.latitude, longitude: loc.coords.longitude });
    })();
  }, []);

  const region = useMemo(() => {
    if (!center) return null;
    const delta = radius * 0.02;
    return { ...center, latitudeDelta: delta, longitudeDelta: delta };
  }, [center, radius]);

  const handleMapPress = async (e: MapPressEvent) => {
    const coords = e.nativeEvent.coordinate;
    setCenter(coords);
    // Reverse geocode to get postcode and address
    const place = await getPlaceNameFromCoordinates(coords);
    if (place.postCode) setPostCode(place.postCode);
    if (place.location) setAddress(place.location);
  };

  if (!center || !region) return <View style={styles.placeholder} />;

  return (
    <View style={styles.container}>
      {/* Radius Slider */}
      <View style={styles.sliderContainer}>
        <View style={styles.row}>
          <Text>Radius</Text>
          <Text>{radius} km</Text>
        </View>
        <Slider
          defaultValue={[radius]}
          max={maxRadiusKm}
          min={1}
          step={1}
          value={[radius]}
          onValueChange={([v]) => setRadius(v)}
        >
          <Slider.Track>
            <Slider.TrackActive backgroundColor="$primary500" />
          </Slider.Track>
          <Slider.Thumb index={0} backgroundColor="$primary500" size="$1" circular />
        </Slider>
        <Text fontSize="$1" color="$grayscale500">Tap the map to move the center</Text>
      </View>

      {/* Map */}
      <View style={styles.mapWrapper}>
        <MapView
          provider={PROVIDER_GOOGLE}
          style={StyleSheet.absoluteFillObject}
          initialRegion={region}
          region={region}
          onPress={handleMapPress}
          showsUserLocation
        >
          <Marker coordinate={center} />
          <Circle
            center={center}
            radius={radius * 1000}
            fillColor="rgba(28, 173, 60, 0.4)"
            strokeColor="transparent"
            strokeWidth={2}
          />
        </MapView>
      </View>

      {/* Postcode override */}
      <View style={styles.sliderContainer}>
        <Text>Post Code</Text>
        <Input
          value={postCode}
          onChangeText={setPostCode}
          placeholder="e.g. SW1A 1AA"
          autoCapitalize="characters"
        />
        {address ? <Text fontSize="$1" color="$grayscale500">{address}</Text> : null}
      </View>

      <PrimaryButton
        mx="$4"
        mb="$4"
        disabled={!center || !postCode}
        onPress={() =>
          onZoneConfirmed({ center, radiusKm: radius, postCode, address })
        }
      >
        Save Zone
      </PrimaryButton>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { width: "100%" },
  placeholder: { width: "100%", height: 400 },
  mapWrapper: { width: "100%", height: 350 },
  sliderContainer: { padding: 16, gap: 8 },
  row: { flexDirection: "row", justifyContent: "space-between" },
});
```

**Step 2 — Multi-zone support**

Therapists can cover multiple areas. Store as an array in your form/state:

```typescript
// In your therapist profile form state
type TherapistProfileForm = {
  // ... other fields
  serviceZones: TServiceZone[];
};
```

Display saved zones as a list. Each zone shows a `CirclePointedMapView` preview (already exists — reuse it directly, passing `coords` and `radius`).

**Step 3 — Sheet wrapper (follow existing pattern)**

Wrap `TherapistAreaSelectorMap` in a `SheetUIComponent` (same as `LocationPickerSheet`). Follow the exact same sheet pattern:

```tsx
// packages/app/components/common/therapist-area-selector-sheet.component.tsx
import { SheetUIComponent } from "@app/app/ui/sheet";
import { TherapistAreaSelectorMap, type TServiceZone } from "./therapist-area-selector-map.component";

type Props = {
  open: boolean;
  setOpen: (v: boolean) => void;
  onZoneConfirmed: (zone: TServiceZone) => void;
  existingZone?: TServiceZone;
};

export const TherapistAreaSelectorSheet = ({ open, setOpen, onZoneConfirmed, existingZone }: Props) => (
  <SheetUIComponent
    open={open}
    setOpen={setOpen}
    dismissOnSnapToBottom
    snapPointsType="fit"
    snapPointsArray={[90, 0]}
  >
    <TherapistAreaSelectorMap
      initialZone={existingZone}
      onZoneConfirmed={(zone) => {
        onZoneConfirmed(zone);
        setOpen(false);
      }}
    />
  </SheetUIComponent>
);
```

### API Shape Expected

```typescript
// POST /therapist/service-zones
{
  zones: Array<{
    latitude: number;
    longitude: number;
    radiusKm: number;
    postCode: string;
    address: string;
  }>
}
```

---

## Feature 2 — Navigate to Client Location

**What it does**: Therapist taps "Navigate" and the OS native maps app opens with turn-by-turn directions to the client's address.

**Strategy**: Deep-link to Apple Maps (iOS) or Google Maps (Android). Do NOT use in-app routing — users prefer their native maps app and this avoids Google Directions API per-request costs.

### Implementation

Add this utility to `packages/config/src/helpers/index.ts` (check it doesn't exist first):

```typescript
import { Linking, Platform, Alert } from "react-native";

export const openNativeNavigation = async ({
  latitude,
  longitude,
  label,
}: {
  latitude: number;
  longitude: number;
  label?: string;
}) => {
  const encodedLabel = encodeURIComponent(label ?? "Destination");
  const appleUrl = `maps://app?daddr=${latitude},${longitude}&q=${encodedLabel}`;
  const googleUrl = `google.navigation:q=${latitude},${longitude}`;
  const googleFallback = `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`;

  if (Platform.OS === "ios") {
    const canOpen = await Linking.canOpenURL(appleUrl);
    if (canOpen) {
      Linking.openURL(appleUrl);
    } else {
      Linking.openURL(googleFallback);
    }
  } else {
    const canOpen = await Linking.canOpenURL(googleUrl);
    if (canOpen) {
      Linking.openURL(googleUrl);
    } else {
      Linking.openURL(googleFallback);
    }
  }
};
```

### Usage in therapist booking/order screen

```tsx
import { openNativeNavigation } from "@app/config";

// In the therapist's booking detail component
<PrimaryButton
  onPress={() =>
    openNativeNavigation({
      latitude: booking.client.address.latitude,
      longitude: booking.client.address.longitude,
      label: booking.client.name,
    })
  }
>
  Navigate to Client
</PrimaryButton>
```

**No additional packages needed.** `Linking` is built into React Native.

---

## Feature 3 — Real-Time Therapist Location (Client Side)

### Agreed Strategy

- **Backend**: Therapist device pushes location update every 5 minutes via background task.
- **Client side**: Fetches last known therapist location from backend when:
  1. Screen opens (on mount)
  2. User manually pulls to refresh
  3. Does NOT poll or use WebSockets — cost-efficient, no persistent connection
- **Render optimization**: Only re-renders the map marker if coordinates actually changed.

### Part A — Therapist Side: Push Location Every 5 Minutes

Location: `packages/app/hooks/use-therapist-location-broadcast.hook.ts`

```typescript
import { useEffect, useRef } from "react";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import * as BackgroundFetch from "expo-background-fetch";

// Define a background task name (must be registered at module level, outside components)
const LOCATION_UPDATE_TASK = "therapist-location-update";

// Register the task at module level
TaskManager.defineTask(LOCATION_UPDATE_TASK, async () => {
  try {
    const { status } = await Location.getBackgroundPermissionsAsync();
    if (status !== "granted") return BackgroundFetch.BackgroundFetchResult.Failed;

    const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });

    // Call your API — import your API client
    await updateTherapistLocation({
      latitude: loc.coords.latitude,
      longitude: loc.coords.longitude,
    });

    return BackgroundFetch.BackgroundFetchResult.NewData;
  } catch {
    return BackgroundFetch.BackgroundFetchResult.Failed;
  }
});

// Replace with your actual API call
async function updateTherapistLocation(coords: { latitude: number; longitude: number }) {
  // POST /therapist/location  { latitude, longitude }
  // Use your project's API client/fetcher here
}

export function useTherapistLocationBroadcast(isActive: boolean) {
  useEffect(() => {
    if (!isActive) return;

    let registered = false;

    const setup = async () => {
      const fg = await Location.requestForegroundPermissionsAsync();
      const bg = await Location.requestBackgroundPermissionsAsync();

      if (fg.status !== "granted" || bg.status !== "granted") return;

      await BackgroundFetch.registerTaskAsync(LOCATION_UPDATE_TASK, {
        minimumInterval: 5 * 60, // 5 minutes in seconds
        stopOnTerminate: false,
        startOnBoot: true,
      });
      registered = true;
    };

    setup();

    return () => {
      if (registered) {
        BackgroundFetch.unregisterTaskAsync(LOCATION_UPDATE_TASK).catch(() => {});
      }
    };
  }, [isActive]);
}
```

**Install required packages**:
```bash
expo install expo-background-fetch expo-task-manager
```

**In `app.json` / `app.config.js`** add background modes:
```json
{
  "expo": {
    "ios": {
      "infoPlist": {
        "UIBackgroundModes": ["fetch", "location"]
      }
    },
    "android": {
      "permissions": ["ACCESS_BACKGROUND_LOCATION", "ACCESS_FINE_LOCATION"]
    }
  }
}
```

### Part B — Client Side: Pull-on-Open + Manual Refresh

Location: `packages/app/hooks/use-therapist-live-location.hook.ts`

```typescript
import { useCallback, useEffect, useRef, useState } from "react";

export type TTherapistLiveLocation = {
  therapistId: string;
  latitude: number;
  longitude: number;
  updatedAt: string; // ISO string
};

type UseTherapistLiveLocationOptions = {
  therapistId: string;
  fetchLocation: (therapistId: string) => Promise<TTherapistLiveLocation>;
  enabled?: boolean;
};

export function useTherapistLiveLocation({
  therapistId,
  fetchLocation,
  enabled = true,
}: UseTherapistLiveLocationOptions) {
  const [location, setLocation] = useState<TTherapistLiveLocation | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const prevCoords = useRef<{ lat: number; lng: number } | null>(null);

  const fetch = useCallback(async () => {
    if (!enabled) return;
    setIsLoading(true);
    setError(null);
    try {
      const result = await fetchLocation(therapistId);
      // Only update state if coordinates actually changed — prevents unnecessary re-renders
      if (
        result.latitude !== prevCoords.current?.lat ||
        result.longitude !== prevCoords.current?.lng
      ) {
        prevCoords.current = { lat: result.latitude, lng: result.longitude };
        setLocation(result);
      }
    } catch (e) {
      setError("Could not get therapist location");
    } finally {
      setIsLoading(false);
    }
  }, [therapistId, fetchLocation, enabled]);

  // Fetch on mount
  useEffect(() => {
    fetch();
  }, [fetch]);

  return { location, isLoading, error, refetch: fetch };
}
```

### Part C — Client Tracking Screen Component

Location: `packages/app/components/booking/therapist-tracking-map.component.tsx`

```tsx
import MapView, { Marker, PROVIDER_GOOGLE } from "react-native-maps";
import { StyleSheet, RefreshControl, ScrollView } from "react-native";
import { View, Text, YStack } from "@app/ui";
import { useTherapistLiveLocation } from "@app/app/hooks/use-therapist-live-location.hook";
import type { TTherapistLiveLocation } from "@app/app/hooks/use-therapist-live-location.hook";
import { formatDistanceToNow } from "date-fns";

type Props = {
  therapistId: string;
  fetchLocation: (id: string) => Promise<TTherapistLiveLocation>;
  clientAddress: { latitude: number; longitude: number };
};

export const TherapistTrackingMap: React.FC<Props> = ({
  therapistId,
  fetchLocation,
  clientAddress,
}) => {
  const { location, isLoading, refetch } = useTherapistLiveLocation({
    therapistId,
    fetchLocation,
  });

  const region = location
    ? {
        latitude: location.latitude,
        longitude: location.longitude,
        latitudeDelta: 0.05,
        longitudeDelta: 0.05,
      }
    : null;

  return (
    <ScrollView
      contentContainerStyle={{ flex: 1 }}
      refreshControl={
        <RefreshControl refreshing={isLoading} onRefresh={refetch} />
      }
    >
      <View style={styles.mapWrapper}>
        {region ? (
          <MapView
            provider={PROVIDER_GOOGLE}
            style={StyleSheet.absoluteFillObject}
            initialRegion={region}
            region={region}
          >
            {/* Therapist marker */}
            <Marker
              coordinate={{ latitude: location!.latitude, longitude: location!.longitude }}
              title="Your Therapist"
              description="Last known location"
            />
            {/* Client location marker */}
            <Marker
              coordinate={clientAddress}
              title="Your Location"
              pinColor="blue"
            />
          </MapView>
        ) : (
          <View style={styles.placeholder}>
            <Text>Waiting for therapist location...</Text>
          </View>
        )}
      </View>
      {location?.updatedAt && (
        <YStack p="$4">
          <Text color="$grayscale500" fontSize="$2">
            Location last updated {formatDistanceToNow(new Date(location.updatedAt), { addSuffix: true })}
          </Text>
        </YStack>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  mapWrapper: { width: "100%", height: 400 },
  placeholder: { flex: 1, alignItems: "center", justifyContent: "center" },
});
```

### API Endpoints Required

```
POST /therapist/location
Body: { latitude: number, longitude: number }
Auth: therapist JWT
Response: { success: true }

GET /therapist/:id/location
Auth: client JWT (must be in an active booking with this therapist)
Response: { therapistId, latitude, longitude, updatedAt }
```

---

## Feature 4 — Nearby Therapists Discovery Map

**What it does**: Client opens a map view showing pins for all therapists within a configurable radius. Tapping a pin shows a callout with therapist name/avatar and a button to view full profile.

### Implementation

**Step 1 — Multi-marker map component**

Location: `packages/app/components/search/nearby-therapists-map.component.tsx`

Uses existing `react-native-maps` `<Marker>` with `<Callout>` for the tap-to-profile behavior.

```tsx
import MapView, { Marker, Callout, PROVIDER_GOOGLE } from "react-native-maps";
import * as Location from "expo-location";
import { useEffect, useMemo, useState } from "react";
import { StyleSheet, TouchableOpacity } from "react-native";
import { View, Text, Image, YStack, XStack } from "@app/ui";
import { getCoordinateDistance } from "@app/config";

export type TNearbyTherapist = {
  id: string;
  name: string;
  avatarUrl?: string;
  rating?: number;
  latitude: number;
  longitude: number;
  specialties?: string[];
};

type NearbyTherapistsMapProps = {
  therapists: TNearbyTherapist[];
  radiusKm?: number;
  onTherapistPress: (therapistId: string) => void;
};

export const NearbyTherapistsMap: React.FC<NearbyTherapistsMapProps> = ({
  therapists,
  radiusKm = 20,
  onTherapistPress,
}) => {
  const [userLocation, setUserLocation] = useState<{ latitude: number; longitude: number } | null>(null);

  useEffect(() => {
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") return;
      const loc = await Location.getCurrentPositionAsync({});
      setUserLocation({ latitude: loc.coords.latitude, longitude: loc.coords.longitude });
    })();
  }, []);

  const region = useMemo(() => {
    if (!userLocation) return null;
    const delta = radiusKm * 0.02;
    return { ...userLocation, latitudeDelta: delta, longitudeDelta: delta };
  }, [userLocation, radiusKm]);

  // Filter to radius using existing getCoordinateDistance utility
  const nearbyTherapists = useMemo(() => {
    if (!userLocation) return therapists;
    return therapists.filter((t) => {
      const dist = getCoordinateDistance({
        from: userLocation,
        to: { latitude: t.latitude, longitude: t.longitude },
      });
      return dist <= radiusKm * 1000;
    });
  }, [therapists, userLocation, radiusKm]);

  if (!userLocation || !region) {
    return <View style={styles.mapWrapper} />;
  }

  return (
    <View style={styles.mapWrapper}>
      <MapView
        provider={PROVIDER_GOOGLE}
        style={StyleSheet.absoluteFillObject}
        initialRegion={region}
        showsUserLocation
      >
        {nearbyTherapists.map((therapist) => (
          <Marker
            key={therapist.id}
            coordinate={{ latitude: therapist.latitude, longitude: therapist.longitude }}
            title={therapist.name}
          >
            <Callout onPress={() => onTherapistPress(therapist.id)}>
              <YStack p="$2" gap="$2" minWidth={160}>
                <XStack gap="$2" alignItems="center">
                  {therapist.avatarUrl && (
                    <Image
                      source={{ uri: therapist.avatarUrl }}
                      width={36}
                      height={36}
                      borderRadius={18}
                    />
                  )}
                  <YStack>
                    <Text fontWeight="600">{therapist.name}</Text>
                    {therapist.rating && (
                      <Text fontSize="$1" color="$grayscale500">
                        ★ {therapist.rating.toFixed(1)}
                      </Text>
                    )}
                  </YStack>
                </XStack>
                <TouchableOpacity onPress={() => onTherapistPress(therapist.id)}>
                  <Text color="$primary500" fontSize="$2" textAlign="center">
                    View Profile →
                  </Text>
                </TouchableOpacity>
              </YStack>
            </Callout>
          </Marker>
        ))}
      </MapView>
    </View>
  );
};

const styles = StyleSheet.create({
  mapWrapper: { width: "100%", height: 500 },
});
```

**Step 2 — Radius filter integration**

Reuse the existing `LocationRadiusMap` component's pattern. The radius slider is already built — wire it to a state variable that drives the `radiusKm` prop of `NearbyTherapistsMap`.

**Step 3 — Navigation on callout press**

```tsx
// In the parent screen
const handleTherapistPress = (id: string) => {
  router.push(`/therapist/${id}`); // adjust to your route
};
```

### API Endpoint Required

```
GET /therapists/nearby?lat=X&lng=Y&radius=Z
Auth: client JWT
Response: {
  therapists: Array<{
    id, name, avatarUrl, rating, latitude, longitude, specialties
  }>
}
```

The backend should use a geo-query (PostGIS `ST_DWithin`, MongoDB `$geoWithin`, or Haversine SQL). The `getCoordinateDistance` utility can do client-side pre-filtering as a fallback if the backend returns a broader dataset.

---

## Execution Protocol (One Feature at a Time)

When the user asks you to implement any of these features:

```
1. Read the codebase first (see Pre-Implementation Protocol above)
2. Identify all reusable components and utilities — list them to the user
3. Implement ONE feature completely
4. Report:
   - ✅ What was created (file paths)
   - ♻️ What was reused (component/utility names)
   - 🔌 What API endpoints the backend needs to add
   - ➡️ What feature is next
5. Do not move to the next feature until the user confirms
```

---

## Folder Conventions (from source app)

| Type | Location |
|---|---|
| Shared map components | `packages/app/components/common/` |
| Feature-specific map components | `packages/app/components/{feature}/` |
| Hooks | `packages/app/hooks/` |
| Shared types + utilities | `packages/config/src/helpers/index.ts` |
| Feature-specific types | alongside the component or in `packages/config/src/services/{feature}/` |
| UI primitives (Button, Sheet, Input) | `packages/app/ui/` — never recreate, always import |

---

## Styling Conventions

- Use `@app/ui` primitives (`View`, `Text`, `YStack`, `XStack`, `H4`) — never plain RN `View`/`Text` unless inside `StyleSheet.create` for the map wrapper
- Map containers always use `StyleSheet.create` with `position: "absolute", top: 0, left: 0, right: 0, bottom: 0` for the inner map
- Circle fill: `rgba(28, 173, 60, 0.4)` (green) with `strokeColor: "transparent"` — keep consistent with existing components
- Radius conversion: always store in km in state, multiply by 1000 when passing to `<Circle radius>` (which takes meters)
- Sheet pattern: always use `SheetUIComponent` from `@app/app/ui/sheet`, snapPoints `[80, 65, 0]` for most map sheets

---

## Common Pitfalls

| Pitfall | Fix |
|---|---|
| `MapView` shows blank on Android | Ensure `PROVIDER_GOOGLE` is set and API key is in `AndroidManifest.xml` |
| Google Places not returning results | Check API key has Places API enabled in Google Cloud Console |
| Background location not working on iOS | `UIBackgroundModes` must include `"location"` in `app.json` |
| `onPress` on `Callout` not firing | Wrap content in `TouchableOpacity` — the `onPress` on `<Callout>` alone is unreliable on Android |
| Radius circle flickering on re-render | Memoize `center` and `radius` with `useMemo` — avoid inline objects as props |
| `getCoordinateDistance` returns meters | Result is in meters — divide by 1000 to compare with km values |
