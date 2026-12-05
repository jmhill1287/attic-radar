// https://www.spc.noaa.gov/gis/
const urls = {
    // The old 'significant_*' (hatched) layers were removed: SPC stopped updating them on 2026-03-03.
    // Their replacement, Conditional Intensity Groups (CIG1-3), ships inside the tornado / wind /
    // hail / day 3 probabilistic files below; fetch_data.js splits them out and draws them as hatching.
    convective: {
        categorical: {
            'day1': 'https://www.spc.noaa.gov/products/outlook/day1otlk_cat.lyr.geojson',
            'day2': 'https://www.spc.noaa.gov/products/outlook/day2otlk_cat.lyr.geojson',
            'day3': 'https://www.spc.noaa.gov/products/outlook/day3otlk_cat.lyr.geojson',
        },

        probabalistic: {
            'day3': 'https://www.spc.noaa.gov/products/outlook/day3otlk_prob.lyr.geojson',
            'day4': 'https://www.spc.noaa.gov/products/exper/day4-8/day4prob.lyr.geojson',
            'day5': 'https://www.spc.noaa.gov/products/exper/day4-8/day5prob.lyr.geojson',
            'day6': 'https://www.spc.noaa.gov/products/exper/day4-8/day6prob.lyr.geojson',
            'day7': 'https://www.spc.noaa.gov/products/exper/day4-8/day7prob.lyr.geojson',
            'day8': 'https://www.spc.noaa.gov/products/exper/day4-8/day8prob.lyr.geojson',
        },

        tornado: {
            'day1': 'https://www.spc.noaa.gov/products/outlook/day1otlk_torn.lyr.geojson',
            'day2': 'https://www.spc.noaa.gov/products/outlook/day2otlk_torn.lyr.geojson',
        },

        wind: {
            'day1': 'https://www.spc.noaa.gov/products/outlook/day1otlk_wind.lyr.geojson',
            'day2': 'https://www.spc.noaa.gov/products/outlook/day2otlk_wind.lyr.geojson',
        },

        hail: {
            'day1': 'https://www.spc.noaa.gov/products/outlook/day1otlk_hail.lyr.geojson',
            'day2': 'https://www.spc.noaa.gov/products/outlook/day2otlk_hail.lyr.geojson',
        },
    },
    fire: {
        dryt: {
            'day1': 'https://www.spc.noaa.gov/products/fire_wx/day1fw_dryt.lyr.geojson',
            'day2': 'https://www.spc.noaa.gov/products/fire_wx/day2fw_dryt.lyr.geojson'
        },
        windrh: {
            'day1': 'https://www.spc.noaa.gov/products/fire_wx/day1fw_windrh.lyr.geojson',
            'day2': 'https://www.spc.noaa.gov/products/fire_wx/day2fw_windrh.lyr.geojson'
        },

        dryt_categorical: {
            'day3': 'https://www.spc.noaa.gov/products/exper/fire_wx/day3fw_drytcat.lyr.geojson',
            'day4': 'https://www.spc.noaa.gov/products/exper/fire_wx/day4fw_drytcat.lyr.geojson',
            'day5': 'https://www.spc.noaa.gov/products/exper/fire_wx/day5fw_drytcat.lyr.geojson',
            'day6': 'https://www.spc.noaa.gov/products/exper/fire_wx/day6fw_drytcat.lyr.geojson',
            'day7': 'https://www.spc.noaa.gov/products/exper/fire_wx/day7fw_drytcat.lyr.geojson',
            'day8': 'https://www.spc.noaa.gov/products/exper/fire_wx/day8fw_drytcat.lyr.geojson',
        },
        dryt_probabalistic: {
            'day3': 'https://www.spc.noaa.gov/products/exper/fire_wx/day3fw_drytprob.lyr.geojson',
            'day4': 'https://www.spc.noaa.gov/products/exper/fire_wx/day4fw_drytprob.lyr.geojson',
            'day5': 'https://www.spc.noaa.gov/products/exper/fire_wx/day5fw_drytprob.lyr.geojson',
            'day6': 'https://www.spc.noaa.gov/products/exper/fire_wx/day6fw_drytprob.lyr.geojson',
            'day7': 'https://www.spc.noaa.gov/products/exper/fire_wx/day7fw_drytprob.lyr.geojson',
            'day8': 'https://www.spc.noaa.gov/products/exper/fire_wx/day8fw_drytprob.lyr.geojson',
        },

        windrh_categorical: {
            'day3': 'https://www.spc.noaa.gov/products/exper/fire_wx/day3fw_windrhcat.lyr.geojson',
            'day4': 'https://www.spc.noaa.gov/products/exper/fire_wx/day4fw_windrhcat.lyr.geojson',
            'day5': 'https://www.spc.noaa.gov/products/exper/fire_wx/day5fw_windrhcat.lyr.geojson',
            'day6': 'https://www.spc.noaa.gov/products/exper/fire_wx/day6fw_windrhcat.lyr.geojson',
            'day7': 'https://www.spc.noaa.gov/products/exper/fire_wx/day7fw_windrhcat.lyr.geojson',
            'day8': 'https://www.spc.noaa.gov/products/exper/fire_wx/day8fw_windrhcat.lyr.geojson',
        },
        windrh_probabalistic: {
            'day3': 'https://www.spc.noaa.gov/products/exper/fire_wx/day3fw_windrhprob.lyr.geojson',
            'day4': 'https://www.spc.noaa.gov/products/exper/fire_wx/day4fw_windrhprob.lyr.geojson',
            'day5': 'https://www.spc.noaa.gov/products/exper/fire_wx/day5fw_windrhprob.lyr.geojson',
            'day6': 'https://www.spc.noaa.gov/products/exper/fire_wx/day6fw_windrhprob.lyr.geojson',
            'day7': 'https://www.spc.noaa.gov/products/exper/fire_wx/day7fw_windrhprob.lyr.geojson',
            'day8': 'https://www.spc.noaa.gov/products/exper/fire_wx/day8fw_windrhprob.lyr.geojson',
        },
    },

    // day1: {
    //     convective: {
    //         categorical: 'https://www.spc.noaa.gov/products/outlook/day1otlk_cat.lyr.geojson',
    //         tornado: 'https://www.spc.noaa.gov/products/outlook/day1otlk_torn.lyr.geojson',
    //         significant_tornado: 'https://www.spc.noaa.gov/products/outlook/day1otlk_sigtorn.lyr.geojson',
    //         wind: 'https://www.spc.noaa.gov/products/outlook/day1otlk_wind.lyr.geojson',
    //         significant_wind: 'https://www.spc.noaa.gov/products/outlook/day1otlk_sigwind.lyr.geojson',
    //         hail: 'https://www.spc.noaa.gov/products/outlook/day1otlk_hail.lyr.geojson',
    //         significant_hail: 'https://www.spc.noaa.gov/products/outlook/day1otlk_sighail.lyr.geojson',
    //     },
    //     fire: {
    //         dryt: 'https://www.spc.noaa.gov/products/fire_wx/day1fw_dryt.lyr.geojson',
    //         windrh: 'https://www.spc.noaa.gov/products/fire_wx/day1fw_windrh.lyr.geojson',
    //     }
    // },
    // day2: {
    //     convective: {
    //         categorical: 'https://www.spc.noaa.gov/products/outlook/day2otlk_cat.lyr.geojson',
    //         tornado: 'https://www.spc.noaa.gov/products/outlook/day2otlk_torn.lyr.geojson',
    //         significant_tornado: 'https://www.spc.noaa.gov/products/outlook/day2otlk_sigtorn.lyr.geojson',
    //         wind: 'https://www.spc.noaa.gov/products/outlook/day2otlk_wind.lyr.geojson',
    //         significant_wind: 'https://www.spc.noaa.gov/products/outlook/day2otlk_sigwind.lyr.geojson',
    //         hail: 'https://www.spc.noaa.gov/products/outlook/day2otlk_hail.lyr.geojson',
    //         significant_hail: 'https://www.spc.noaa.gov/products/outlook/day2otlk_sighail.lyr.geojson',
    //     },
    //     fire: {
    //         dryt: 'https://www.spc.noaa.gov/products/fire_wx/day2fw_dryt.lyr.geojson',
    //         windrh: 'https://www.spc.noaa.gov/products/fire_wx/day2fw_windrh.lyr.geojson',
    //     }
    // },
    // day3: {
    //     convective: {
    //         categorical: 'https://www.spc.noaa.gov/products/outlook/day3otlk_cat.lyr.geojson',
    //         probabalistic: 'https://www.spc.noaa.gov/products/outlook/day3otlk_prob.lyr.geojson',
    //         significant_probabalistic: 'https://www.spc.noaa.gov/products/outlook/day3otlk_sigprob.lyr.geojson',
    //     },
    //     fire: {
    //         dryt_categorical: 'https://www.spc.noaa.gov/products/exper/fire_wx/day3fw_drytcat.lyr.geojson',
    //         dryt_probabalistic: 'https://www.spc.noaa.gov/products/exper/fire_wx/day3fw_drytprob.lyr.geojson',
    //         windrh_categorical: 'https://www.spc.noaa.gov/products/exper/fire_wx/day3fw_windrhcat.lyr.geojson',
    //         windrh_probabalistic: 'https://www.spc.noaa.gov/products/exper/fire_wx/day3fw_windrhprob.lyr.geojson',
    //     }
    // },
    // day4: {
    //     convective: {
    //         probabalistic: 'https://www.spc.noaa.gov/products/exper/day4-8/day4prob.lyr.geojson',
    //     },
    //     fire: {
    //         dryt_categorical: 'https://www.spc.noaa.gov/products/exper/fire_wx/day4fw_drytcat.lyr.geojson',
    //         dryt_probabalistic: 'https://www.spc.noaa.gov/products/exper/fire_wx/day4fw_drytprob.lyr.geojson',
    //         windrh_categorical: 'https://www.spc.noaa.gov/products/exper/fire_wx/day4fw_windrhcat.lyr.geojson',
    //         windrh_probabalistic: 'https://www.spc.noaa.gov/products/exper/fire_wx/day4fw_windrhprob.lyr.geojson',
    //     }
    // },
    // day5: {
    //     convective: {
    //         probabalistic: 'https://www.spc.noaa.gov/products/exper/day4-8/day5prob.lyr.geojson',
    //     },
    //     fire: {
    //         dryt_categorical: 'https://www.spc.noaa.gov/products/exper/fire_wx/day5fw_drytcat.lyr.geojson',
    //         dryt_probabalistic: 'https://www.spc.noaa.gov/products/exper/fire_wx/day5fw_drytprob.lyr.geojson',
    //         windrh_categorical: 'https://www.spc.noaa.gov/products/exper/fire_wx/day5fw_windrhcat.lyr.geojson',
    //         windrh_probabalistic: 'https://www.spc.noaa.gov/products/exper/fire_wx/day5fw_windrhprob.lyr.geojson',
    //     }
    // },
    // day6: {
    //     convective: {
    //         probabalistic: 'https://www.spc.noaa.gov/products/exper/day4-8/day6prob.lyr.geojson',
    //     },
    //     fire: {
    //         dryt_categorical: 'https://www.spc.noaa.gov/products/exper/fire_wx/day6fw_drytcat.lyr.geojson',
    //         dryt_probabalistic: 'https://www.spc.noaa.gov/products/exper/fire_wx/day6fw_drytprob.lyr.geojson',
    //         windrh_categorical: 'https://www.spc.noaa.gov/products/exper/fire_wx/day6fw_windrhcat.lyr.geojson',
    //         windrh_probabalistic: 'https://www.spc.noaa.gov/products/exper/fire_wx/day6fw_windrhprob.lyr.geojson',
    //     }
    // },
    // day7: {
    //     convective: {
    //         probabalistic: 'https://www.spc.noaa.gov/products/exper/day4-8/day7prob.lyr.geojson',
    //     },
    //     fire: {
    //         dryt_categorical: 'https://www.spc.noaa.gov/products/exper/fire_wx/day7fw_drytcat.lyr.geojson',
    //         dryt_probabalistic: 'https://www.spc.noaa.gov/products/exper/fire_wx/day7fw_drytprob.lyr.geojson',
    //         windrh_categorical: 'https://www.spc.noaa.gov/products/exper/fire_wx/day7fw_windrhcat.lyr.geojson',
    //         windrh_probabalistic: 'https://www.spc.noaa.gov/products/exper/fire_wx/day7fw_windrhprob.lyr.geojson',
    //     }
    // },
    // day8: {
    //     convective: {
    //         probabalistic: 'https://www.spc.noaa.gov/products/exper/day4-8/day8prob.lyr.geojson',
    //     },
    //     fire: {
    //         dryt_categorical: 'https://www.spc.noaa.gov/products/exper/fire_wx/day8fw_drytcat.lyr.geojson',
    //         dryt_probabalistic: 'https://www.spc.noaa.gov/products/exper/fire_wx/day8fw_drytprob.lyr.geojson',
    //         windrh_categorical: 'https://www.spc.noaa.gov/products/exper/fire_wx/day8fw_windrhcat.lyr.geojson',
    //         windrh_probabalistic: 'https://www.spc.noaa.gov/products/exper/fire_wx/day8fw_windrhprob.lyr.geojson',
    //     }
    // },
}

module.exports = urls;