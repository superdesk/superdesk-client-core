import React from 'react';

import {IDesk} from 'superdesk-api';

import {DonutChart} from 'superdesk-ui-framework/react';

interface IProps {
    desk: IDesk;
    label: string;
    total: number;
    donutData: any;
    onDeskSelect?(desk: IDesk): void;
}

// The chart draws on a canvas, which can't read CSS variables, so `var(--token)` colours
// are resolved to the value the current theme gives them.
function resolveCssColor(color: string): string {
    if (!color.startsWith('var(')) {
        return color;
    }

    const probe = document.createElement('span');

    probe.style.color = color;
    document.body.appendChild(probe);

    const resolved = getComputedStyle(probe).color;

    probe.remove();

    return resolved;
}

function resolveDonutColors(donutData: any) {
    // DonutChart modifies the prop which breaks JSON.stringify, use deep copy
    const data = JSON.parse(JSON.stringify(donutData));

    data.datasets.forEach((dataset) => {
        if (Array.isArray(dataset.backgroundColor)) {
            dataset.backgroundColor = dataset.backgroundColor.map(resolveCssColor);
        }
    });

    return data;
}

export class CardComponent extends React.Component<IProps, {}> {
    private chartOptions: any = {
        legend: false,
        tooltips: false,
    };

    selectDesk(desk: IDesk) {
        if (this.props.onDeskSelect) {
            this.props.onDeskSelect(desk);
        }
    }

    shouldComponentUpdate(nextProps) {
        // only update when donut data changes
        return JSON.stringify(nextProps.donutData) !== JSON.stringify(this.props.donutData);
    }

    render() {
        return (
            <div className="sd-board" >
                <div
                    className={'sd-board__header' + (this.props.onDeskSelect ? ' sd-board__header--clickable' : '')}
                    onClick={() => this.selectDesk(this.props.desk)}
                >
                    <h3 className="sd-board__header-title">{this.props.desk.name}</h3>
                </div>
                <div className="sd-board__content sd-padding-t--1">
                    <div className="sd-board__content-block">
                        <ul className="sd-board__list">
                            <li className="sd-board__list-item">
                                <span className="sd-board__item-count--large">
                                    {this.props.total}
                                </span>
                                <p className="sd-board__count-label sd-margin-b--0">{this.props.label}</p>
                                { this.props.donutData ? (
                                    <div className="sd-board__doughnut-chart">
                                        <DonutChart
                                            width="40px"
                                            height="40px"
                                            data={resolveDonutColors(this.props.donutData)}
                                            options={this.chartOptions}
                                        />

                                        <span className="sd-board__doughnut-chart-number">{this.props.total}</span>
                                    </div>
                                ) : null }
                            </li>
                            {this.props.children}
                        </ul>
                    </div>
                </div>
            </div >
        );
    }
}
