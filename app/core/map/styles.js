const map = require('./map');
const set_layer_order = require('./setLayerOrder');
const map_funcs = require('./mapFunctions');

function change_map_style(style) {
    if (window.atticData.default_styles == undefined) {
        window.atticData.default_styles = {
            background:   map.getPaintProperty('background', 'background-color'),
            landuse_park: map.getPaintProperty('landuse_park', 'fill-color'),
            landuse_res:  map.getPaintProperty('landuse_residential', 'fill-color'),
            landcover:    map.getPaintProperty('landcover_wood', 'fill-color'),
            water:        map.getPaintProperty('water', 'fill-color'),
        };
    }

    function set_dark() {
        const ds = window.atticData.default_styles;
        map.setPaintProperty('background', 'background-color', ds.background);
        map.setPaintProperty('landuse_park', 'fill-color', ds.landuse_park);
        map.setPaintProperty('landuse_residential', 'fill-color', ds.landuse_res);
        map.setPaintProperty('landcover_wood', 'fill-color', ds.landcover);
        map.setPaintProperty('water', 'fill-color', ds.water);
    }

    function set_light() {
        const white = 'rgb(246, 244, 237)';
        const blue = 'rgb(136, 190, 227)';
        const lightGreen = 'rgb(220, 230, 215)';

        map.setPaintProperty('background', 'background-color', white);
        map.setPaintProperty('landuse_park', 'fill-color', lightGreen);
        map.setPaintProperty('landuse_residential', 'fill-color', white);
        map.setPaintProperty('landcover_wood', 'fill-color', lightGreen);
        map.setPaintProperty('water', 'fill-color', blue);
    }

    if (style == 'satellite') {
        window.atticData.map_type = 'satellite';
        set_dark();

        if (!map.getSource('esri-satellite')) {
            map.addSource('esri-satellite', {
                type: 'raster',
                tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
                tileSize: 256,
                attribution: 'Tiles © Esri'
            });
            map.addLayer(
                { id: 'satellite-map', type: 'raster', source: 'esri-satellite' },
                map_funcs.get_base_layer()
            );
        }
    } else if (style == 'dark') {
        window.atticData.map_type = 'dark';
        set_dark();

        if (map.getLayer('satellite-map')) {
            map.removeLayer('satellite-map');
            map.removeSource('esri-satellite');
        }
    } else if (style == 'light') {
        window.atticData.map_type = 'light';
        set_light();

        if (map.getLayer('satellite-map')) {
            map.removeLayer('satellite-map');
            map.removeSource('esri-satellite');
        }
    }

    set_layer_order();
}

module.exports = change_map_style;