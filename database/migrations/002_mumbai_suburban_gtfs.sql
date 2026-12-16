CREATE TABLE IF NOT EXISTS mumbai_routes (
    route_id      VARCHAR(30) PRIMARY KEY,
    short_name    VARCHAR(30) NOT NULL,
    long_name     VARCHAR(200) NOT NULL,
    color_hex     VARCHAR(10)
);

CREATE TABLE IF NOT EXISTS mumbai_stops (
    stop_id       VARCHAR(60) PRIMARY KEY,
    stop_name     VARCHAR(150) NOT NULL,
    stop_name_mr  VARCHAR(150),
    stop_name_hi  VARCHAR(150),
    lat           DOUBLE PRECISION NOT NULL,
    lon           DOUBLE PRECISION NOT NULL,
    location      GEOGRAPHY(POINT, 4326)
);

CREATE TABLE IF NOT EXISTS mumbai_trips (
    trip_id       VARCHAR(80) PRIMARY KEY,
    route_id      VARCHAR(30) NOT NULL REFERENCES mumbai_routes(route_id),
    service_id    VARCHAR(30),
    headsign      VARCHAR(150),
    train_number  VARCHAR(30),
    direction_id  SMALLINT,
    shape_id      VARCHAR(50)
);

CREATE TABLE IF NOT EXISTS mumbai_stop_times (
    id             BIGSERIAL PRIMARY KEY,
    trip_id        VARCHAR(80) NOT NULL REFERENCES mumbai_trips(trip_id),
    stop_id        VARCHAR(60) NOT NULL REFERENCES mumbai_stops(stop_id),
    stop_sequence  INTEGER NOT NULL,
    arrival_time   VARCHAR(10),
    departure_time VARCHAR(10),
    dep_minutes    INTEGER
);

CREATE INDEX IF NOT EXISTS idx_mst_stop_dep ON mumbai_stop_times (stop_id, dep_minutes);
CREATE INDEX IF NOT EXISTS idx_mst_trip_seq ON mumbai_stop_times (trip_id, stop_sequence);
CREATE INDEX IF NOT EXISTS idx_mt_route ON mumbai_trips (route_id);
