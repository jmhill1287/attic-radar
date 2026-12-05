const map = require('../core/map/map');
const set_layer_order = require('../core/map/setLayerOrder');
const turf = require('@turf/turf');
const luxon = require('luxon');
const AtticPopup = require('../core/popup/AtticPopup');
const ut = require('../core/utils');

const spc_layers = ['spc_cig_border', 'spc_cig_fill', 'spc_border', 'spc_fill'];
const spc_sources = ['spc_cig_source', 'spc_source'];

function _return_time_range(properties) {
    function _parse_format_date_string(date_string) {
        if (!date_string) return '?';
        const date = luxon.DateTime.fromFormat(date_string, 'yyyyMMddHHmm', { zone: 'UTC' });
        return date.toLocal().toFormat('EEE MMM d, h:mm a');
    }

    return [_parse_format_date_string(properties.ISSUE), _parse_format_date_string(properties.EXPIRE)];
}

function _return_time_range_html(issue_formatted, expire_formatted) {
    return `\
<p style="margin: 0px; font-size: 11px">&nbsp;&nbsp;&nbsp;${issue_formatted} thru</p>\
<p style="margin: 0px; font-size: 11px">&nbsp;&nbsp;&nbsp;${expire_formatted}</p>`;
}

function hide_layers() {
    for (const layer of spc_layers) {
        if (map.getLayer(layer)) map.removeLayer(layer);
    }
    for (const source of spc_sources) {
        if (map.getSource(source)) map.removeSource(source);
    }
}

// Hatch patterns for the Conditional Intensity Groups: CIG1 = single diagonal hatch,
// CIG2 = cross-hatch, CIG3 = dense cross-hatch. Drawn on a transparent tile so the
// probability colors underneath stay visible.
function _add_cig_patterns() {
    const pixel_ratio = 2;
    const levels = {
        'spc-cig-1': { spacing: 16, cross: false },
        'spc-cig-2': { spacing: 16, cross: true },
        'spc-cig-3': { spacing: 8, cross: true },
    };

    for (const [name, opts] of Object.entries(levels)) {
        if (map.hasImage(name)) continue;

        const size = opts.spacing * pixel_ratio;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
        ctx.lineWidth = 1.5 * pixel_ratio;
        ctx.lineCap = 'square';

        ctx.beginPath();
        // shifted copies so the lines continue across tile edges
        for (const k of [-size, 0, size]) {
            ctx.moveTo(k, size);
            ctx.lineTo(k + size, 0);
            if (opts.cross) {
                ctx.moveTo(k, 0);
                ctx.lineTo(k + size, size);
            }
        }
        ctx.stroke();

        map.addImage(name, ctx.getImageData(0, 0, size, size), { pixelRatio: pixel_ratio });
    }
}

function _get_text_url(category, day) {
    if (category == 'Categorical') {
        return `https://tgftp.nws.noaa.gov/data/raw/ac/acus0${day}.kwns.swo.dy${day}.txt`;
    }
}

function _click_listener(e) {
    if (map.queryRenderedFeatures(e.point)[0].layer.id == "stationSymbolLayer") return;
    const properties = e.features[0].properties;

    var current_info = $('#spcDataInfo').find('b').text();
    current_info = current_info.split(' ');
    const category = current_info[0];
    const day = current_info[current_info.length - 1];

    const text_url = _get_text_url(category, day);
    if (text_url) {
        fetch(ut.phpProxy + text_url)
        .then(response => response.text())
        .then(text => {
            console.log(text);
        })
    }

    var popup_html = `<div><b>${properties.LABEL2}</b></div>`;

    const cig_features = map.getLayer('spc_cig_fill') ? map.queryRenderedFeatures(e.point, { layers: ['spc_cig_fill'] }) : [];
    const cig_labels = [...new Set(cig_features.map(feature => feature.properties.LABEL2))];
    for (const label of cig_labels) {
        popup_html += `<div>${label}</div>`;
    }

    new AtticPopup(e.lngLat, popup_html).add_to_map();
}

function plot_data(geojson, cig_geojson, time_properties, formatted_day, formatted_category) {
    const is_empty = turf.coordAll(geojson).length == 0;
    const [issue_formatted, expire_formatted] = _return_time_range(time_properties);

    var spc_info_html =
`<b>${formatted_category} - ${formatted_day}</b>`

    if (is_empty) {
        spc_info_html +=
`<p style="margin: 0px; font-size: 13px; font-weight: bold" class="old-file">EMPTY DATA</p>`
    }

    spc_info_html +=
`<i class="helperText" style="opacity: 50%">
${_return_time_range_html(issue_formatted, expire_formatted)}
</i>`;
    $('#spcDataInfo').html(spc_info_html);

    hide_layers();

    map.addSource('spc_source', {
        'type': 'geojson',
        data: geojson
    });

    // fill
    map.addLayer({
        'id': 'spc_fill',
        'type': 'fill',
        'source': 'spc_source',
        'paint': {
            'fill-outline-color': ['get', 'stroke'],
            'fill-color': ['get', 'fill'],
            'fill-opacity': 1, // 0.5
        },
        'layout': {
            'fill-sort-key': ['get', 'zindex']
        }
    });
    // outline
    map.addLayer({
        'id': 'spc_border',
        'type': 'line',
        'source': 'spc_source',
        'paint': {
            'line-color': ['get', 'stroke'],
            'line-width': 3
        },
        'layout': {
            'line-sort-key': ['get', 'zindex']
        }
    });

    if (cig_geojson.features.length) {
        _add_cig_patterns();

        map.addSource('spc_cig_source', {
            'type': 'geojson',
            data: cig_geojson
        });
        map.addLayer({
            'id': 'spc_cig_fill',
            'type': 'fill',
            'source': 'spc_cig_source',
            'paint': {
                'fill-pattern': ['match', ['get', 'LABEL'],
                    'CIG3', 'spc-cig-3',
                    'CIG2', 'spc-cig-2',
                    'spc-cig-1'
                ],
            }
        });
        map.addLayer({
            'id': 'spc_cig_border',
            'type': 'line',
            'source': 'spc_cig_source',
            'paint': {
                'line-color': '#000000',
                'line-width': 2,
                'line-dasharray': [2, 2],
            }
        });
    }

    set_layer_order();

    map.off('click', 'spc_fill', _click_listener);
    map.on('click', 'spc_fill', _click_listener);
}

module.exports = plot_data;
module.exports.hide_layers = hide_layers;
