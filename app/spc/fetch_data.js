const urls = require('./urls');
const plot_data = require('./plot_data');
const fix_geojson_layering = require('./fix_geojson_layering');

// Since early 2026, SPC ships Conditional Intensity Group areas ("CIG1", "CIG2", ...)
// inside the tornado / wind / hail / day 3 probability files. They replaced the old
// hatched "significant" layers and must be drawn as hatching on top of the probability
// contours, not as another filled contour.
function _is_cig_feature(feature) {
    const label = feature.properties && feature.properties.LABEL;
    return typeof label == 'string' && label.startsWith('CIG');
}

function fetch_spc_data(type, category, day) {
    function capitalize_first_letter(str) { return str.charAt(0).toUpperCase() + str.slice(1); }
    // https://stackoverflow.com/a/38757490
    const split_at = (index, xs) => [xs.slice(0, index), xs.slice(index)]

    const split_day = split_at(3, day);
    const formatted_day = `${capitalize_first_letter(split_day[0])} ${split_day[1]}`;
    const formatted_category = capitalize_first_letter(category);

    // SPC serves these files with CORS enabled, so no proxy is needed
    fetch(urls[type][category][day], { cache: 'no-store' })
    .then(response => response.json())
    .then(geojson => {
        // keep the issue / expire times even when the outlook has no areas
        const time_properties = geojson.features.length ? geojson.features[0].properties : {};

        const cig_geojson = {
            'type': 'FeatureCollection',
            'features': geojson.features.filter(_is_cig_feature),
        };
        geojson.features = geojson.features.filter(feature => !_is_cig_feature(feature));

        geojson = fix_geojson_layering(geojson);
        plot_data(geojson, cig_geojson, time_properties, formatted_day, formatted_category);
    })
}

module.exports = fetch_spc_data;
